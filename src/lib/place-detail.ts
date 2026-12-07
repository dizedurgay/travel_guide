import "server-only";
import { metroCity } from "./geonames";
import { fetchPlace } from "./overpass";
import { withWikiNames } from "./places";
import { ratingSummary } from "./ratings";
import { cachedTranslation, canTranslate, wikidataDescription } from "./translate";
import { wikiScoreFor } from "./scoring";
import { fetchWikiInfos, fetchWikiSummary, thumbAt, type WikiSummary } from "./wiki";
import type { OsmType, Place, RatingSummary } from "./types";

export type PlaceDetail = {
  place: Place;
  wikiScore: number | null;
  sitelinks: number | null;
  pageviews: number | null;
  summary: WikiSummary | null;
  /** Özet kullanıcının dilinde değilse: hazır makine çevirisi (yoksa null, istemci yoklar) */
  translated: string | null;
  /** ...ve çeviri yapılabilir mi (dil çifti destekleniyor, model kapalı değil) */
  translatable: boolean;
  /** Wikidata'nın kullanıcı dilindeki kısa tanımı */
  description: string | null;
  user: RatingSummary;
  timezone: string;
  country: string;
  /** Yere en yakın şehir (plan adı önerisi, geri bağlantısı) */
  nearCity: { id: string; name: string; names?: Partial<Record<"tr" | "en", string>> };
};

const OSM_TYPES: OsmType[] = ["node", "way", "relation"];

export async function getPlaceDetail(
  osmType: string,
  osmId: string,
  lang: "tr" | "en",
): Promise<PlaceDetail | null> {
  if (!OSM_TYPES.includes(osmType as OsmType) || !/^\d+$/.test(osmId)) return null;
  const place = await fetchPlace(osmType as OsmType, Number(osmId));
  if (!place) return null;

  const [wikiMap, user] = await Promise.all([
    place.wikidata ? fetchWikiInfos([place.wikidata]) : Promise.resolve(new Map()),
    ratingSummary(place.id),
  ]);
  const found = place.wikidata ? wikiMap.get(place.wikidata) : undefined;
  const score = wikiScoreFor(found);
  const info = score != null ? found : undefined;
  let summary: WikiSummary | null = null;
  if (info) {
    try {
      summary = await fetchWikiSummary(info, lang);
      if (summary) summary = { ...summary, image: thumbAt(summary.image, 500) };
    } catch (err) {
      console.warn("[place] summary", (err as Error).message);
    }
  }
  let translated: string | null = null;
  let description: string | null = null;
  const foreign = !!summary && summary.lang !== lang;
  if (foreign && place.wikidata) {
    [translated, description] = await Promise.all([
      cachedTranslation(summary!.extract, summary!.lang, lang),
      wikidataDescription(place.wikidata, lang),
    ]);
  }
  const near = metroCity(place.lat, place.lng);
  const { timezone, country } = near;
  return {
    place: { ...place, names: withWikiNames(place.names, found) },
    wikiScore: score,
    sitelinks: info?.sitelinks ?? null,
    pageviews: info?.pageviews ?? null,
    summary,
    translated,
    translatable: foreign && canTranslate(summary!.lang, lang),
    description,
    user,
    timezone,
    country,
    nearCity: { id: near.id, name: near.name, names: near.names },
  };
}
