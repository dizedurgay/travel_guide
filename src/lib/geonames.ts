import "server-only";
import fs from "node:fs";
import path from "node:path";
import { fold } from "./text";
import type { City, CitySearchResult } from "./types";

type Row = [number, string, string, number, number, string, number, number, string[]];

type Store = {
  timezones: string[];
  rows: Row[];
  byId: Map<number, Row>;
  /** Türkçe adlar (Wikidata, scripts/city-names.mjs) — yalnızca GeoNames adından farklı olanlar */
  trNames: Map<number, string>;
  folded: { name: string; ascii: string; alt: string[]; tr?: string }[];
};

function readTrNames(): Map<number, string> {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "city-names-tr.json"), "utf8")) as Record<string, string>;
    return new Map(Object.entries(raw).map(([id, name]) => [Number(id), name]));
  } catch {
    return new Map();
  }
}

const g = globalThis as unknown as { __tgCities?: Store };

function load(): Store {
  if (g.__tgCities) return g.__tgCities;
  const file = path.join(process.cwd(), "data", "cities.json");
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as { timezones: string[]; cities: Row[] };
  const trNames = readTrNames();
  const store: Store = {
    timezones: raw.timezones,
    rows: raw.cities,
    byId: new Map(raw.cities.map((r) => [r[0], r])),
    trNames,
    folded: raw.cities.map((r) => {
      const tr = trNames.get(r[0]);
      return { name: fold(r[1]), ascii: fold(r[2]), alt: r[8].map(fold), tr: tr ? fold(tr) : undefined };
    }),
  };
  g.__tgCities = store;
  return store;
}

function toCity(r: Row, s: Store): City {
  return {
    id: String(r[0]),
    name: r[1],
    lat: r[3],
    lng: r[4],
    country: r[5],
    population: r[6],
    timezone: s.timezones[r[7]],
    ...(s.trNames.has(r[0]) ? { names: { tr: s.trNames.get(r[0]) } } : {}),
  };
}

export function getGeoCity(id: number): City | null {
  const s = load();
  const r = s.byId.get(id);
  return r ? toCity(r, s) : null;
}

/** GeoNames'te en az bir şehri olan ülkelerin ISO kodları */
export function countryCodes(): string[] {
  return [...new Set(load().rows.map((r) => r[5]))].filter((c) => /^[A-Z]{2}$/.test(c));
}

/** İki nokta arasındaki yaklaşık mesafe (km) */
function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const x = (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

/**
 * Daha büyük bir şehre bu kadar yakın kayıtlar o şehrin ilçesi sayılır (ör. Esenyurt → İstanbul).
 * Yarıçap büyük şehrin nüfusuyla ölçeklenir; sabit bir yarıçap Malta gibi küçük ülkelerde
 * gerçek şehirleri de siliyordu.
 */
function districtRadiusKm(population: number): number {
  if (population >= 1_000_000) return 25;
  if (population >= 200_000) return 12;
  return 5;
}

/** Ülkenin büyük şehirleri; büyük şehirlerin ilçeleri (GeoNames'te ayrı kayıt) listeden çıkarılır */
export function citiesByCountry(country: string, limit = 40): City[] {
  const s = load();
  const out: City[] = [];
  for (const r of s.rows) {
    if (r[5] !== country) continue;
    if (out.some((c) => distanceKm(c.lat, c.lng, r[3], r[4]) < districtRadiusKm(c.population))) continue;
    out.push(toCity(r, s));
    if (out.length >= limit) break;
  }
  return out;
}

/** Ad, ASCII ad ve alternatif adlarda arar; tam eşleşme > önek eşleşmesi, sonra nüfus */
export function searchCities(query: string, limit = 8): CitySearchResult[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const s = load();
  const scored: { row: Row; score: number }[] = [];
  for (let i = 0; i < s.rows.length; i++) {
    const f = s.folded[i];
    let score = 0;
    if (f.name === q || f.ascii === q || f.tr === q) score = 3;
    else if (f.alt.includes(q)) score = 2.5;
    else if (f.name.startsWith(q) || f.ascii.startsWith(q) || f.tr?.startsWith(q)) score = 2;
    else if (f.alt.some((a) => a.startsWith(q))) score = 1.5;
    if (score) scored.push({ row: s.rows[i], score });
  }
  // rows zaten nüfusa göre sıralı; sort kararlı olduğu için eşit skorlarda nüfus sırası korunur
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ row }) => ({
    id: String(row[0]),
    name: row[1],
    ...(s.trNames.has(row[0]) ? { names: { tr: s.trNames.get(row[0]) } } : {}),
    country: row[5],
    population: row[6],
    lat: row[3],
    lng: row[4],
    source: "geonames",
  }));
}

/**
 * Noktanın ait olduğu büyük şehir: ilçe yarıçapı içinde kalınan en kalabalık şehir
 * (ör. Esenler'deki bir kafe → İstanbul). Hiçbirinin içinde değilse en yakın şehir.
 */
export function metroCity(lat: number, lng: number): City {
  const s = load();
  // rows nüfusa göre azalan sırada: ilk uyan en büyük şehirdir
  for (const r of s.rows) {
    if (distanceKm(lat, lng, r[3], r[4]) < districtRadiusKm(r[6])) return toCity(r, s);
  }
  return toCity(nearestRow(lat, lng, s), s);
}

/** En yakın GeoNames şehrinin saat dilimi ve ülkesi (Nominatim sonuçları ve yer detayları için) */
export function nearestCityInfo(lat: number, lng: number): { timezone: string; country: string } {
  const s = load();
  const best = nearestRow(lat, lng, s);
  return { timezone: s.timezones[best[7]], country: best[5] };
}

function nearestRow(lat: number, lng: number, s: Store): Row {
  let best = s.rows[0];
  let bestD = Infinity;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  for (const r of s.rows) {
    const dLat = r[3] - lat;
    let dLng = Math.abs(r[4] - lng);
    if (dLng > 180) dLng = 360 - dLng;
    const d = dLat * dLat + dLng * cosLat * (dLng * cosLat);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

export function nearestTimezone(lat: number, lng: number): string {
  return nearestCityInfo(lat, lng).timezone;
}
