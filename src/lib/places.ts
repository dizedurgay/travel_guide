import "server-only";
import { getGeoCity } from "./geonames";
import { clearPlacesJob, ensurePlacesJob, getPlacesJob } from "./jobs";
import { lookupOsmCity } from "./nominatim";
import { localCityPlaces, localOsmStatus } from "./osm-local";
import { peekCityPlaces } from "./overpass";
import { ratingSummaries } from "./ratings";
import { bayesian, mean, priorFor, wikiScoreFor } from "./scoring";
import { nameFromWikiTitle } from "./names";
import { cachedWikiInfos, fillWikiInfos } from "./wiki";
import type { Category, City, Place, RankedPlace, WikiInfo } from "./types";

/**
 * Yerin dile göre adı: OSM'deki name:tr / name:en yoksa o dildeki Vikipedi başlığı
 * (ör. "Colosseo" → "Kolezyum"). Wikidata kaydı bir yer değilse (kişi vb.) başlık kullanılmaz.
 */
export function withWikiNames(names: Place["names"], info: WikiInfo | undefined): Place["names"] {
  if (!info || info.isPlace === false) return names;
  return {
    tr: names.tr ?? nameFromWikiTitle(info.titles.tr),
    en: names.en ?? nameFromWikiTitle(info.titles.en),
  };
}

export async function resolveCity(id: string, lang: string): Promise<City | null> {
  if (/^\d+$/.test(id)) return getGeoCity(Number(id));
  if (id.startsWith("osm-")) return lookupOsmCity(id, lang);
  return null;
}

/**
 * Yerleri Wiki skoru + kullanıcı puanıyla sıralar (oylar her seferinde DB'den taze okunur).
 * Wiki bilgisi yalnızca önbellekten okunur; eksikler arka planda tamamlanır, sonraki açılışta yansır.
 */
export async function rankPlaces(places: Place[]): Promise<RankedPlace[]> {
  const [wiki, user] = await Promise.all([
    cachedWikiInfos(places.map((p) => p.wikidata).filter((q): q is string => !!q)),
    ratingSummaries(places.map((p) => p.id)),
  ]);

  const withWiki = places.map((p) => {
    const info = p.wikidata ? wiki.get(p.wikidata) : undefined;
    const score = wikiScoreFor(info);
    return {
      ...p,
      names: withWikiNames(p.names, info),
      wikiScore: score,
      thumb: score != null ? info?.thumb : undefined,
      user: user.get(p.id) ?? { avg: null, count: 0 },
    };
  });
  const catMean = mean(withWiki.map((p) => p.wikiScore).filter((s): s is number => s != null));

  return withWiki
    .map((p) => ({
      ...p,
      combined: bayesian(p.user.avg, p.user.count, priorFor(p.wikiScore, catMean)),
    }))
    .sort((a, b) => b.combined - a.combined || b.richness - a.richness);
}

export type PlacesState =
  | {
      status: "ready";
      places: RankedPlace[];
      stale: boolean;
      /** Wiki puanlarının bir kısmı henüz gelmedi; sayfa birkaç saniye sonra yenilenebilir */
      wikiPending?: boolean;
      /** Yerel OSM verisinin tarihi (YYYY-AA-GG); veri Overpass'tan geldiyse yok */
      osmDate?: string | null;
    }
  | { status: "pending"; elapsedMs: number }
  | { status: "error"; error: string };

/** İlk açılışta eksik Wiki bilgileri için en fazla bu kadar beklenir */
const WIKI_BUDGET_MS = 3500;

/** Listedeki eksik Wiki bilgilerini çeker; WIKI_BUDGET_MS içinde bitmezse arkada sürer ve true döner */
async function warmWiki(places: Place[]): Promise<boolean> {
  const qids = places.map((p) => p.wikidata).filter((q): q is string => !!q);
  if (!qids.length) return false;
  const done = await Promise.race([
    fillWikiInfos(qids).then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), WIKI_BUDGET_MS)),
  ]);
  return !done;
}

/**
 * Sayfayı bekletmeyen erişim.
 * - Yerel OSM verisi varsa (npm run osm:import) liste veritabanından anında gelir.
 * - Yoksa Overpass önbelleği: veri varsa (eski olsa da) hemen döner; yoksa arka plan işini başlatıp
 *   "pending" döner. Eski veri dönerken arkada tazeleme de başlatılır.
 */
export async function getPlacesState(city: City, category: Category): Promise<PlacesState> {
  const local = await localCityPlaces(city, category).catch((err) => {
    console.warn("[osm-local] sorgu hata verdi, Overpass'a düşülüyor:", (err as Error).message);
    return null;
  });
  if (local) {
    const wikiPending = await warmWiki(local);
    const status = await localOsmStatus();
    return { status: "ready", places: await rankPlaces(local), stale: false, wikiPending, osmDate: status?.dataDate ?? null };
  }

  const hit = await peekCityPlaces(city, category);
  if (hit) {
    if (!hit.fresh) ensurePlacesJob(city, category);
    return { status: "ready", places: await rankPlaces(hit.value), stale: !hit.fresh };
  }
  const prev = getPlacesJob(city, category);
  if (prev?.status === "error") {
    // Hatayı bir kez bildir; bir sonraki istek (ör. "Tekrar dene") işi yeniden başlatır
    clearPlacesJob(city, category);
    return { status: "error", error: prev.error ?? "unknown" };
  }
  const job = ensurePlacesJob(city, category);
  return { status: "pending", elapsedMs: Date.now() - job.startedAt };
}
