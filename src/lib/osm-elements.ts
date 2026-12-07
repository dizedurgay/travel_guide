/**
 * OSM öğelerini uygulamanın yer biçimine çeviren saf yardımcılar (sunucu bağımlılığı yok, test edilir).
 * Overpass (src/lib/overpass.ts) ve yerel veritabanı (src/lib/osm-local.ts) ortak kullanır.
 */
import type { Category, City, OsmType, Place } from "./types";

/** Overpass sonucundan en fazla bu kadar yer tutulur (etiket zenginliğine göre) */
export const MAX_PLACES = 150;
export type Element = {
  type: OsmType;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

// Tek başına pek ilgi çekmeyen tarihi kayıtlar: sadece Wikidata kaydı varsa alınır.
// scripts/osm/load.sql aynı listeyi kullanır (tests/osm-local.test.ts denetler).
export const MINOR_HISTORIC =
  "memorial|boundary_stone|milestone|wayside_cross|wayside_shrine|yes|stone|marker|plaque|district|heritage";

export function radiusFor(city: City) {
  if (city.population >= 1_000_000) return 10_000;
  if (city.population >= 250_000) return 6_000;
  if (city.population >= 50_000) return 4_000;
  return 3_000;
}

function addressOf(t: Record<string, string>): string | undefined {
  const street = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" ");
  const parts = [street, t["addr:district"] ?? t["addr:suburb"], t["addr:city"]].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

function categoryOf(t: Record<string, string>): { category: Category; kind: string } | null {
  if (t.amenity === "cafe") return { category: "cafe", kind: "cafe" };
  if (t.amenity && /^(bar|pub|biergarten)$/.test(t.amenity)) return { category: "bar", kind: t.amenity };
  if (t.historic) return { category: "historic", kind: t.historic === "yes" ? (t.tourism ?? "historic") : t.historic };
  if (t.tourism === "museum" || t.tourism === "attraction") return { category: "historic", kind: t.tourism };
  return null;
}

export function toPlace(el: Element, forced?: Category): Place | null {
  const t = el.tags ?? {};
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (!t.name || lat == null || lng == null) return null;
  const cat = categoryOf(t);
  if (!cat) return null;
  if (forced && cat.category !== forced) {
    // ör. hem historic hem amenity=cafe olan bir yapı: istenen kategoriye yerleştir
    cat.category = forced;
    if (forced === "historic") cat.kind = t.historic ?? t.tourism ?? "historic";
  }
  const website = t.website ?? t["contact:website"];
  const phone = t.phone ?? t["contact:phone"];
  const p: Place = {
    id: `${el.type}/${el.id}`,
    osmType: el.type,
    osmId: el.id,
    name: t.name,
    names: { tr: t["name:tr"], en: t["name:en"] },
    category: cat.category,
    kind: cat.kind,
    lat,
    lng,
    openingHours: t.opening_hours,
    wikidata: t.wikidata,
    wikipedia: t.wikipedia,
    website,
    phone,
    address: addressOf(t),
    cuisine: t.cuisine,
    richness: 0,
  };
  // Zincir markaların (Starbucks vb.) wikidata'sı yere değil markaya aittir; onu skora katma
  if (t["brand:wikidata"] && t["brand:wikidata"] === t.wikidata) p.wikidata = undefined;
  p.richness =
    (p.wikidata ? 6 : 0) +
    (p.wikipedia ? 2 : 0) +
    (p.openingHours ? 2 : 0) +
    (website ? 1 : 0) +
    (phone ? 0.5 : 0) +
    (p.address ? 0.5 : 0) +
    (t.image || t.wikimedia_commons ? 1 : 0) +
    (t.heritage ? 1.5 : 0) +
    (t.brand ? -1 : 0);
  return p;
}

/**
 * OSM öğelerinden şehir listesini çıkarır: yere çevir, tekrarları ele, aynı adlıları birleştir
 * (ör. bir müzenin hem binası hem alanı), etiket zenginliğine göre ilk MAX_PLACES.
 * Overpass ve yerel veritabanı aynı adımı kullanır.
 */
export function pickPlaces(elements: Element[], category: Category): Place[] {
  const seen = new Set<string>();
  const byName = new Map<string, Place>();
  for (const el of elements) {
    const p = toPlace(el, category);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    const k = p.name.toLowerCase();
    const prev = byName.get(k);
    if (!prev || p.richness > prev.richness) byName.set(k, p);
  }
  return [...byName.values()].sort((a, b) => b.richness - a.richness).slice(0, MAX_PLACES);
}

/** Yerel veritabanındaki satır (osm_places) */
export type OsmRow = { osm_type: string; osm_id: string | number; tags: Record<string, string>; lat: number; lng: number };

const OSM_TYPES = new Set<OsmType>(["node", "way", "relation"]);

/** Veritabanı satırını Overpass öğe biçimine çevirir (geri kalan adımlar ortak) */
export function rowToElement(row: OsmRow): Element | null {
  const type = row.osm_type as OsmType;
  const id = Number(row.osm_id);
  if (!OSM_TYPES.has(type) || !Number.isSafeInteger(id)) return null;
  const pos = { lat: Number(row.lat), lon: Number(row.lng) };
  return type === "node" ? { type, id, ...pos, tags: row.tags } : { type, id, center: pos, tags: row.tags };
}
