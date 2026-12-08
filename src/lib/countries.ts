import "server-only";
import fs from "node:fs";
import path from "node:path";
import {
  buildCountryIndex,
  listCountryEntries,
  searchCountryIndex,
  type CountryEntry,
  type CountryIndex,
  type CountryListItem,
} from "./country-search";
import { citiesByCountry, countryCodes } from "./geonames";

type Feature = { properties: { iso: string | null; en: string; tr: string; lat: number; lng: number } };

const g = globalThis as unknown as { __tgCountries?: { entries: Map<string, CountryEntry>; index: CountryIndex } };

function load() {
  if (g.__tgCountries) return g.__tgCountries;
  const geo = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public", "data", "countries.geojson"), "utf8"),
  ) as { features: Feature[] };
  const shapes = new Map(geo.features.filter((f) => f.properties.iso).map((f) => [f.properties.iso!, f.properties]));
  const trNames = new Intl.DisplayNames(["tr"], { type: "region" });
  const enNames = new Intl.DisplayNames(["en"], { type: "region" });

  const entries = new Map<string, CountryEntry>();
  // GeoNames'te şehri olan tüm ülkeler (~240), 110m haritasında poligonu olmayan küçük ülkeler dahil
  for (const iso of countryCodes()) {
    const shape = shapes.get(iso);
    const biggest = citiesByCountry(iso, 1)[0];
    const lat = shape?.lat ?? biggest?.lat;
    const lng = shape?.lng ?? biggest?.lng;
    if (lat == null || lng == null) continue;
    const tr = trNames.of(iso) ?? shape?.tr ?? iso;
    const en = enNames.of(iso) ?? shape?.en ?? iso;
    entries.set(iso, {
      iso,
      names: { tr, en },
      aliases: [shape?.tr, shape?.en].filter((a): a is string => !!a && a !== tr && a !== en),
      lat,
      lng,
    });
  }
  g.__tgCountries = { entries, index: buildCountryIndex([...entries.values()]) };
  return g.__tgCountries;
}

export function searchCountries(query: string, lang: "tr" | "en", limit = 3) {
  return searchCountryIndex(load().index, query, lang, limit);
}

/** Şehri olan tüm ülkeler (~240), dilin alfabesine göre; mobil görünümdeki liste için */
export function listCountries(lang: "tr" | "en"): CountryListItem[] {
  return listCountryEntries([...load().entries.values()], lang);
}

export function getCountry(iso: string): CountryEntry | null {
  return load().entries.get(iso) ?? null;
}
