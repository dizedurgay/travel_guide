/** "Gittim" / "Gitmek istiyorum" işaretlerinden harita renkleri ve istatistikler (saf, istemcide de çalışır) */

export type MarkStatus = "visited" | "wish";
export type MarkKind = "country" | "city";

export type TravelMark = {
  kind: MarkKind;
  /** ülke için ISO kodu, şehir için şehir kimliği */
  ref: string;
  status: MarkStatus;
  /** işaretin ait olduğu ülke (ülke işaretinde ref ile aynı) */
  country: string;
  name: string;
  nameTr?: string | null;
  lat?: number | null;
  lng?: number | null;
};

/** Dünyadaki ülke sayısı (BM üyesi 193 ülke) — "dünyanın %X'i" için */
export const WORLD_COUNTRIES = 193;

/**
 * Her ülkenin harita durumu. Ülke kendisi işaretliyse ya da içinde işaretli bir şehir varsa boyanır;
 * "visited" her zaman "wish"in önüne geçer.
 */
export function countryStatuses(marks: TravelMark[]): Map<string, MarkStatus> {
  const out = new Map<string, MarkStatus>();
  for (const m of marks) {
    const iso = m.country;
    if (!iso || out.get(iso) === "visited") continue;
    out.set(iso, m.status);
  }
  return out;
}

export type TravelStats = {
  visitedCountries: number;
  wishCountries: number;
  visitedCities: number;
  wishCities: number;
  /** gidilen ülkelerin dünyadaki payı, yüzde (tam sayı) */
  worldPercent: number;
};

export function travelStats(marks: TravelMark[]): TravelStats {
  const statuses = countryStatuses(marks);
  let visitedCountries = 0;
  let wishCountries = 0;
  for (const s of statuses.values()) {
    if (s === "visited") visitedCountries++;
    else wishCountries++;
  }
  const cities = marks.filter((m) => m.kind === "city");
  return {
    visitedCountries,
    wishCountries,
    visitedCities: cities.filter((m) => m.status === "visited").length,
    wishCities: cities.filter((m) => m.status === "wish").length,
    worldPercent: Math.round((visitedCountries / WORLD_COUNTRIES) * 100),
  };
}

export const markKey = (kind: MarkKind, ref: string) => `${kind}:${ref}`;

/** İşaret listesini (kind, ref) anahtarlı bir haritaya çevirir */
export function markIndex(marks: TravelMark[]): Map<string, TravelMark> {
  return new Map(marks.map((m) => [markKey(m.kind, m.ref), m]));
}

/** İşaretleri ülkeye göre gruplar: ülke işareti (varsa) ve o ülkedeki şehirler */
export function groupByCountry(marks: TravelMark[]): { country: string; self?: TravelMark; cities: TravelMark[] }[] {
  const groups = new Map<string, { country: string; self?: TravelMark; cities: TravelMark[] }>();
  for (const m of marks) {
    const g = groups.get(m.country) ?? { country: m.country, cities: [] };
    if (m.kind === "country") g.self = m;
    else g.cities.push(m);
    groups.set(m.country, g);
  }
  return [...groups.values()];
}
