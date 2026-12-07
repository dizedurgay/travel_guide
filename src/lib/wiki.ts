import "server-only";
import { cached, DAY, getCachedMany, setCache } from "./cache";
import { fetchJson, mapLimit } from "./http";
import type { WikiInfo } from "./types";

const TTL = 7 * DAY;
const key = (q: string) => `wiki:v2:${q}`;

// Wikipedia dışındaki projeler (Commons, Wikispecies vb.) dil sayısına katılmaz
const NON_WIKIPEDIA = new Set([
  "commonswiki", "specieswiki", "metawiki", "mediawikiwiki", "wikidatawiki",
  "sourceswiki", "wikimaniawiki", "outreachwiki", "foundationwiki", "incubatorwiki",
]);

function siteToHost(site: string): string {
  return `${site.replace(/wiki$/, "").replace(/_/g, "-")}.wikipedia.org`;
}

type Entities = {
  entities: Record<string, { id: string; missing?: string; sitelinks?: Record<string, { site: string; title: string }> }>;
};

type QueryResult = {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: {
      title: string;
      missing?: boolean;
      thumbnail?: { source: string };
      pageviews?: Record<string, number | null>;
    }[];
  };
  continue?: Record<string, string>;
};

async function fetchPagesInfo(host: string, titles: string[]) {
  const out = new Map<string, { views: number; thumb?: string }>();
  const params: Record<string, string> = {
    action: "query",
    prop: "pageimages|pageviews",
    titles: titles.join("|"),
    pithumbsize: "400",
    pvipdays: "60",
    redirects: "1",
    format: "json",
    formatversion: "2",
  };
  const alias = new Map<string, string>(titles.map((t) => [t, t]));
  for (let round = 0; round < 5; round++) {
    const url = `https://${host}/w/api.php?${new URLSearchParams(params)}`;
    const data = await fetchJson<QueryResult>(url);
    const q = data.query;
    for (const n of [...(q?.normalized ?? []), ...(q?.redirects ?? [])]) {
      for (const [orig, cur] of alias) if (cur === n.from) alias.set(orig, n.to);
    }
    for (const p of q?.pages ?? []) {
      const prev = out.get(p.title) ?? { views: 0 };
      if (p.pageviews) {
        prev.views = Object.values(p.pageviews).reduce<number>((s, v) => s + (v ?? 0), 0);
      }
      if (p.thumbnail) prev.thumb = p.thumbnail.source;
      out.set(p.title, prev);
    }
    if (!data.continue) break;
    Object.assign(params, data.continue);
  }
  const byOriginal = new Map<string, { views: number; thumb?: string }>();
  for (const [orig, cur] of alias) {
    const v = out.get(cur);
    if (v) byOriginal.set(orig, v);
  }
  return byOriginal;
}

async function lookupCached(qids: string[]) {
  const unique = [...new Set(qids.filter((q) => /^Q\d+$/.test(q)))];
  const cachedMap = await getCachedMany<WikiInfo>(unique.map(key), TTL);
  const result = new Map<string, WikiInfo>();
  const missing: string[] = [];
  for (const q of unique) {
    const hit = cachedMap.get(key(q));
    if (hit) result.set(q, hit);
    else missing.push(q);
  }
  return { result, missing };
}

const g = globalThis as unknown as { __tgWikiFill?: Map<string, Promise<void>> };

/** Eksik kimlikleri arka planda çeker; aynı kimlik için aynı anda tek istek gider. Bitiş sözlerini döndürür. */
function startFill(missing: string[]): Promise<void>[] {
  const busy = (g.__tgWikiFill ??= new Map());
  const todo = missing.filter((q) => !busy.has(q));
  if (todo.length) {
    const p = fetchWikiInfos(todo)
      .then(
        () => {},
        () => {},
      )
      .finally(() => todo.forEach((q) => busy.delete(q)));
    todo.forEach((q) => busy.set(q, p));
  }
  return missing.map((q) => busy.get(q)).filter((p): p is Promise<void> => !!p);
}

/**
 * Yalnızca önbellekteki bilgileri döndürür, isteği bekletmez. Eksikler arka planda çekilir;
 * aynı kimlik için aynı anda tek istek gider. Wikipedia/Wikidata yavaşken listeler hızlı açılsın diye.
 */
export async function cachedWikiInfos(qids: string[]): Promise<Map<string, WikiInfo>> {
  const { result, missing } = await lookupCached(qids);
  startFill(missing);
  return result;
}

/** Eksik bilgileri çeker ve bitmesini bekler (devam eden çekimlere bağlanır); hata vermez */
export async function fillWikiInfos(qids: string[]): Promise<void> {
  const { missing } = await lookupCached(qids);
  await Promise.all(startFill(missing));
}

/**
 * Wikidata kimlikleri için sayfa görüntülenmesi, dil sayısı ve küçük resim bilgisini getirir.
 * Önbellekte olmayanlar toplu (50'şerli) isteklerle çekilir.
 */
export async function fetchWikiInfos(qids: string[]): Promise<Map<string, WikiInfo>> {
  const { result, missing } = await lookupCached(qids);
  if (!missing.length) return result;

  // 1) Wikidata: sitelink'ler
  const infos: WikiInfo[] = [];
  for (let i = 0; i < missing.length; i += 50) {
    const ids = missing.slice(i, i + 50).join("|");
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids}&props=sitelinks&format=json`;
    try {
      const data = await fetchJson<Entities>(url);
      for (const ent of Object.values(data.entities)) {
        if (ent.missing !== undefined) continue;
        const links = Object.values(ent.sitelinks ?? {}).filter(
          (l) => l.site.endsWith("wiki") && !NON_WIKIPEDIA.has(l.site),
        );
        const by = new Map(links.map((l) => [l.site, l.title]));
        const main = by.has("enwiki") ? "enwiki" : by.has("trwiki") ? "trwiki" : links[0]?.site;
        infos.push({
          wikidata: ent.id,
          pageviews: 0,
          sitelinks: links.length,
          titles: { en: by.get("enwiki"), tr: by.get("trwiki") },
          wiki: main ? siteToHost(main) : undefined,
          title: main ? by.get(main) : undefined,
        });
      }
    } catch (err) {
      console.warn("[wiki] wikidata", (err as Error).message);
    }
  }

  // 2) Wikidata SPARQL: koordinatı (P625) olmayan kayıtlar bir yer değildir.
  //    OSM'de türbe/anıt gibi yapılara bazen kişinin kendi wikidata'sı yazılıyor; bunlar puan almaz.
  const placeIds = await withCoordinates(infos.map((i) => i.wikidata));
  for (const info of infos) info.isPlace = placeIds ? placeIds.has(info.wikidata) : true;

  // 3) Wikipedia: görüntülenme + küçük resim, viki başına 20'şerli gruplar
  const byHost = new Map<string, WikiInfo[]>();
  for (const info of infos) {
    if (!info.wiki || !info.title) continue;
    const arr = byHost.get(info.wiki) ?? [];
    arr.push(info);
    byHost.set(info.wiki, arr);
  }
  const jobs: { host: string; batch: WikiInfo[] }[] = [];
  for (const [host, list] of byHost) {
    for (let i = 0; i < list.length; i += 20) jobs.push({ host, batch: list.slice(i, i + 20) });
  }
  const failed = new Set<string>();
  // Wikimedia API kuralları: istekleri az sayıda ve sıralı gönder
  await mapLimit(jobs, 2, async ({ host, batch }) => {
    try {
      const pages = await fetchPagesInfo(host, batch.map((b) => b.title!));
      for (const b of batch) {
        const p = pages.get(b.title!);
        if (p) {
          b.pageviews = p.views;
          b.thumb = p.thumb;
        }
      }
    } catch (err) {
      for (const b of batch) failed.add(b.wikidata);
      console.warn("[wiki] pages", host, (err as Error).message);
    }
  });

  for (const info of infos) {
    result.set(info.wikidata, info);
    // Eksik (başarısız) sonuçlar önbelleğe yazılmaz, bir sonraki istekte tekrar denenir
    if (!failed.has(info.wikidata)) await setCache(key(info.wikidata), info);
  }
  return result;
}

/** Verilen Wikidata kimliklerinden koordinatı olanları döndürür; servis yanıt vermezse null */
async function withCoordinates(qids: string[]): Promise<Set<string> | null> {
  if (!qids.length) return new Set();
  const out = new Set<string>();
  try {
    for (let i = 0; i < qids.length; i += 200) {
      const values = qids.slice(i, i + 200).map((q) => `wd:${q}`).join(" ");
      const query = `SELECT ?item WHERE { VALUES ?item { ${values} } FILTER EXISTS { ?item wdt:P625 ?c } }`;
      const data = await fetchJson<{ results: { bindings: { item: { value: string } }[] } }>(
        "https://query.wikidata.org/sparql",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/sparql-results+json",
          },
          body: new URLSearchParams({ query, format: "json" }).toString(),
          timeoutMs: 30_000,
        },
      );
      for (const b of data.results.bindings) out.add(b.item.value.split("/").pop()!);
    }
    return out;
  } catch (err) {
    console.warn("[wiki] sparql", (err as Error).message);
    return null;
  }
}

/**
 * Wikimedia yalnızca standart küçük resim boyutlarını sunar (ör. 250, 330, 500, 960);
 * başka bir genişlik istenirse HTTP 400 döner.
 */
export function thumbAt(url: string | undefined, width: 250 | 330 | 500 | 960): string | undefined {
  return url?.replace(/\/\d+px-/, `/${width}px-`);
}

export type WikiSummary = {
  title: string;
  extract: string;
  image?: string;
  url: string;
  lang: string;
};

/** Yer detay sayfası için dile uygun Wikipedia özeti (yoksa İngilizce) */
export async function fetchWikiSummary(info: WikiInfo, lang: "tr" | "en"): Promise<WikiSummary | null> {
  const candidates: [string, string | undefined][] = [
    [lang, info.titles[lang]],
    ["en", info.titles.en],
    [info.wiki?.split(".")[0] ?? "", info.title],
  ];
  const pick = candidates.find(([l, t]) => l && t);
  if (!pick) return null;
  const [l, title] = pick as [string, string];
  return cached(`wikisum:v1:${l}:${title}`, TTL, async () => {
    const url = `https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`;
    const s = await fetchJson<{
      title: string;
      extract: string;
      thumbnail?: { source: string };
      originalimage?: { source: string };
      content_urls?: { desktop?: { page?: string } };
    }>(url);
    return {
      title: s.title,
      extract: s.extract,
      image: s.thumbnail?.source ?? s.originalimage?.source,
      url: s.content_urls?.desktop?.page ?? `https://${l}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      lang: l,
    };
  });
}
