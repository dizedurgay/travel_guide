import "server-only";
import { cached, DAY } from "./cache";
import { fetchJson } from "./http";
import { nearestTimezone } from "./geonames";
import type { City, CitySearchResult } from "./types";

const BASE = process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org";

// Nominatim kullanım politikası: en fazla 1 istek/sn
let queue: Promise<unknown> = Promise.resolve();
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(
    () => new Promise((r) => setTimeout(r, 1100)),
    () => new Promise((r) => setTimeout(r, 1100)),
  );
  return run;
}

type NomResult = {
  osm_type: "node" | "way" | "relation";
  osm_id: number;
  lat: string;
  lon: string;
  name: string;
  display_name: string;
  addresstype?: string;
  extratags?: { population?: string };
  address?: { country_code?: string; state?: string; province?: string; country?: string };
};

const typeLetter = { node: "n", way: "w", relation: "r" } as const;
const letterType = { n: "N", w: "W", r: "R" } as const;

export function osmCityId(osmType: NomResult["osm_type"], osmId: number) {
  return `osm-${typeLetter[osmType]}-${osmId}`;
}

export async function searchNominatim(q: string, lang: string): Promise<CitySearchResult[]> {
  const key = `nom:search:${lang}:${q.toLowerCase().trim()}`;
  return cached(key, 30 * DAY, async () => {
    const url = new URL("/search", BASE);
    url.search = new URLSearchParams({
      q,
      format: "jsonv2",
      addressdetails: "1",
      featureType: "settlement",
      limit: "8",
    }).toString();
    const data = await throttled(() =>
      fetchJson<NomResult[]>(url.toString(), { headers: { "Accept-Language": lang } }),
    );
    return data
      .filter((r) => r.name)
      .map((r) => ({
        id: osmCityId(r.osm_type, r.osm_id),
        name: r.name,
        country: (r.address?.country_code ?? "").toUpperCase(),
        detail: [r.address?.state ?? r.address?.province, r.address?.country]
          .filter(Boolean)
          .join(", "),
        lat: Number(r.lat),
        lng: Number(r.lon),
        source: "osm" as const,
      }));
  });
}

/** "osm-r-123" biçimindeki şehir kimliğini Nominatim'den çözer */
export async function lookupOsmCity(id: string, lang: string): Promise<City | null> {
  const m = /^osm-([nwr])-(\d+)$/.exec(id);
  if (!m) return null;
  const osmIds = `${letterType[m[1] as "n" | "w" | "r"]}${m[2]}`;
  return cached(`nom:lookup:${lang}:${osmIds}`, 30 * DAY, async () => {
    const url = new URL("/lookup", BASE);
    url.search = new URLSearchParams({
      osm_ids: osmIds,
      format: "jsonv2",
      addressdetails: "1",
      extratags: "1",
    }).toString();
    const data = await throttled(() =>
      fetchJson<NomResult[]>(url.toString(), { headers: { "Accept-Language": lang } }),
    );
    const r = data[0];
    if (!r) return null;
    const lat = Number(r.lat);
    const lng = Number(r.lon);
    return {
      id,
      name: r.name || r.display_name.split(",")[0],
      country: (r.address?.country_code ?? "").toUpperCase(),
      lat,
      lng,
      population: Number(r.extratags?.population) || 0,
      timezone: nearestTimezone(lat, lng),
    } satisfies City;
  });
}
