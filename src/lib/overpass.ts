import "server-only";
import { DAY, peek, produce, setCache, setCacheMany, swr } from "./cache";
import { orderEndpoints, recordResult, type Health } from "./endpoint-health";
import { USER_AGENT } from "./http";
import { localPlace } from "./osm-local";
import { pickPlaces, radiusFor, toPlace, MINOR_HISTORIC, type Element } from "./osm-elements";
import type { Category, City, OsmType, Place } from "./types";

// Yalnızca dünya verisi sunan sunucular. Bölgesel aynalar (ör. overpass.osm.ch) boş sonuç döndürüp
// önbelleği bozacağı için eklenmez.
const ENDPOINTS = (
  process.env.OVERPASS_URLS ||
  [
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ].join(",")
)
  .split(",")
  .map((u) => u.trim())
  .filter(Boolean);

/** Yer listeleri bu süre taze sayılır; sonra arkada tazelenir */
export const PLACES_FRESH = 7 * DAY;
/** Overpass çöktüğünde bu yaşa kadar eski liste gösterilebilir */
export const PLACES_MAX_STALE = 60 * DAY;

/** Tek bir sunucuya verilen en uzun süre */
const PER_REQUEST_MS = 90_000;
/** İlk sunucu bu sürede yanıt vermezse sıradaki de paralel denenir */
const HEDGE_AFTER_MS = 10_000;

function selectors(category: Category, around: string): string {
  switch (category) {
    case "cafe":
      return `nwr["amenity"="cafe"]["name"](${around});`;
    case "bar":
      return `nwr["amenity"~"^(bar|pub|biergarten)$"]["name"](${around});`;
    case "historic":
      return [
        `nwr["historic"]["name"]["historic"!~"^(${MINOR_HISTORIC})$"](${around});`,
        `nwr["historic"]["name"]["wikidata"](${around});`,
        `nwr["tourism"="museum"]["name"](${around});`,
        `nwr["tourism"="attraction"]["name"]["wikidata"](${around});`,
      ].join("\n");
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Sunucu sağlık kaydı (SQLite'ta kalıcı, bellekte kopyası) ----------
const HEALTH_KEY = "overpass:health";
const g = globalThis as unknown as { __tgOverpassHealth?: Health };

async function loadHealth(): Promise<Health> {
  if (g.__tgOverpassHealth) return g.__tgOverpassHealth;
  const hit = await peek<Health>(HEALTH_KEY, Infinity).catch(() => null);
  g.__tgOverpassHealth = hit?.value ?? {};
  return g.__tgOverpassHealth;
}

function record(url: string, ok: boolean, ms: number) {
  g.__tgOverpassHealth = recordResult(g.__tgOverpassHealth ?? {}, url, ok, ms, Date.now());
  setCache(HEALTH_KEY, g.__tgOverpassHealth).catch(() => {});
}

class OverpassError extends Error {}

async function attempt(url: string, query: string, signal: AbortSignal): Promise<Element[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "User-Agent": USER_AGENT,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({ data: query }).toString(),
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw new OverpassError(`HTTP ${res.status}`);
  if (!(res.headers.get("content-type") ?? "").includes("json")) {
    throw new OverpassError("non-JSON response (server error page)");
  }
  const json = (await res.json()) as { elements: Element[]; remark?: string };
  if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
    throw new OverpassError(json.remark.slice(0, 120));
  }
  return json.elements;
}

/**
 * Sunucuları sağlık sırasına göre dener. Biri hata verince hemen sıradakine geçer; biri yavaş kalırsa
 * HEDGE_AFTER_MS sonra sıradakini de paralel başlatır (en fazla 2 eşzamanlı). İlk geçerli yanıt kazanır.
 */
function hedged(order: string[], query: string, deadline: number): Promise<Element[]> {
  return new Promise((resolve, reject) => {
    let next = 0;
    let active = 0;
    let settled = false;
    let lastErr: unknown = new OverpassError("no Overpass endpoint available");
    const controllers = new Set<AbortController>();

    const finishIfExhausted = () => {
      if (!settled && active === 0 && (next >= order.length || deadline - Date.now() < 3000)) {
        settled = true;
        reject(lastErr);
      }
    };

    const launch = () => {
      if (settled || next >= order.length) return finishIfExhausted();
      const left = deadline - Date.now();
      if (left < 3000) return finishIfExhausted();
      const url = order[next++];
      const host = new URL(url).host;
      const ctrl = new AbortController();
      controllers.add(ctrl);
      active++;
      const t0 = Date.now();
      const timer = setTimeout(() => ctrl.abort(new OverpassError("timeout")), Math.min(PER_REQUEST_MS, left));
      const hedge = setTimeout(() => {
        if (!settled && active < 2) launch();
      }, HEDGE_AFTER_MS);

      const cleanup = () => {
        clearTimeout(timer);
        clearTimeout(hedge);
        controllers.delete(ctrl);
        active--;
      };

      attempt(url, query, ctrl.signal).then(
        (elements) => {
          cleanup();
          record(url, true, Date.now() - t0);
          if (settled) return;
          settled = true;
          for (const c of controllers) c.abort();
          resolve(elements);
        },
        (err) => {
          cleanup();
          if (settled) return; // kazanan çıktıktan sonra iptal edilen istek: hata sayılmaz
          record(url, false, Date.now() - t0);
          lastErr = err;
          const msg = ctrl.signal.aborted ? "timeout" : (err as Error).message;
          console.warn(`[overpass] ${host}: ${msg}`);
          launch(); // hata: beklemeden sıradakine geç
          finishIfExhausted();
        },
      );
    };

    launch();
  });
}

/** Toplam süre budgetMs ile sınırlı; her turda sağlık kaydına göre sıra yeniden hesaplanır */
async function runQuery(query: string, budgetMs: number): Promise<Element[]> {
  const deadline = Date.now() + budgetMs;
  let lastErr: unknown = new OverpassError("Overpass: no endpoint configured");
  for (let round = 0; deadline - Date.now() > 3000; round++) {
    if (round > 0) await sleep(Math.min(3000 * 2 ** (round - 1), Math.max(0, deadline - Date.now() - 3000)));
    const order = orderEndpoints(ENDPOINTS, await loadHealth(), Date.now());
    try {
      return await hedged(order, query, deadline);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export const placesKey = (cityId: string, category: Category) => `places:v2:${cityId}:${category}`;
const placeKey = (osmType: OsmType, osmId: number) => `place:v1:${osmType}/${osmId}`;

/** Önbellekteki listeyi (süresi dolmuş olsa da, en fazla PLACES_MAX_STALE) döndürür; Overpass'a gitmez */
export async function peekCityPlaces(city: City, category: Category) {
  return peek<Place[]>(placesKey(city.id, category), PLACES_FRESH, PLACES_MAX_STALE);
}

/**
 * Overpass'tan listeyi çekip önbelleğe yazar. Aynı şehir/kategori için eşzamanlı çağrılar tek sorguya
 * indirgenir. Arka plan işlerinden çağrıldığı için süre bütçesi uzundur.
 */
export function refreshCityPlaces(city: City, category: Category, budgetMs = 240_000): Promise<Place[]> {
  return produce(placesKey(city.id, category), async () => {
    const around = `around:${radiusFor(city)},${city.lat},${city.lng}`;
    const query = `[out:json][timeout:80];\n(\n${selectors(category, around)}\n);\nout center tags 2000;`;
    const top = pickPlaces(await runQuery(query, budgetMs), category);
    // Detay sayfası listeden açıldığında Overpass'a tekrar gidilmesin
    await setCacheMany(top.map((p) => [placeKey(p.osmType, p.osmId), p]));
    return top;
  });
}

/**
 * Tek bir OSM öğesini getirir (yer detay sayfası, plan). Önce yerel veritabanına bakar; yoksa önbellek
 * (eski kayıt varsa hemen onu verir) ve Overpass.
 */
export async function fetchPlace(osmType: OsmType, osmId: number): Promise<Place | null> {
  const local = await localPlace(osmType, osmId).catch((err) => {
    console.warn("[osm-local]", (err as Error).message);
    return undefined;
  });
  if (local) return local;
  return swr(placeKey(osmType, osmId), PLACES_FRESH, PLACES_MAX_STALE, async () => {
    const elements = await runQuery(`[out:json][timeout:20];\n${osmType}(${osmId});\nout center tags;`, 25_000);
    return elements[0] ? toPlace(elements[0]) : null;
  });
}
