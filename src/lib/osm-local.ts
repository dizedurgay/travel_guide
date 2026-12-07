import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { pickPlaces, radiusFor, rowToElement, toPlace, type Element, type OsmRow } from "./osm-elements";
import type { Category, City, OsmType, Place } from "./types";

/**
 * Yerel OSM verisi (npm run osm:import → osm_places). Varsa şehir listeleri ve yer detayları Overpass'a
 * gitmeden buradan gelir; yoksa çağıranlar null alır ve Overpass yoluna düşer.
 */

export type OsmStatus = { source: string; dataDate: string | null; rows: number; importedAt: string };

const STATUS_TTL_MS = 60_000;
/** Çok yoğun şehir merkezlerinde bile tüm adayları alıp zenginliğe göre seçebilmek için üst sınır */
const MAX_ROWS = 20_000;

const g = globalThis as unknown as { __tgOsmStatus?: { at: number; value: OsmStatus | null } };

/** Son içe aktarmanın bilgisi; içe aktarma yapılmadıysa null (60 sn bellekte tutulur) */
export async function localOsmStatus(): Promise<OsmStatus | null> {
  const hit = g.__tgOsmStatus;
  if (hit && Date.now() - hit.at < STATUS_TTL_MS) return hit.value;
  let value: OsmStatus | null = null;
  let at = Date.now();
  try {
    const db = await getDb();
    const res = await db.execute<{ source: string; data_date: string | null; row_count: string; imported_at: Date }>(
      sql`SELECT source, data_date::text AS data_date, row_count, imported_at FROM osm_import WHERE id = 1 AND row_count > 0`,
    );
    const r = res.rows[0];
    if (r) {
      value = { source: r.source, dataDate: r.data_date, rows: Number(r.row_count), importedAt: new Date(r.imported_at).toISOString() };
    }
  } catch (err) {
    console.warn("[osm-local] durum okunamadı:", (err as Error).message);
    // Veritabanı geçici olarak kapalıysa "yerel veri yok" sonucu uzun süre akılda kalmasın (5 sn)
    at = Date.now() - STATUS_TTL_MS + 5_000;
  }
  g.__tgOsmStatus = { at, value };
  return value;
}

const FLAG = { cafe: "is_cafe", bar: "is_bar", historic: "is_historic" } as const;

/** Şehir ve kategori için yer listesi (Overpass sonucuyla aynı adımlardan geçer); yerel veri yoksa null */
export async function localCityPlaces(city: City, category: Category): Promise<Place[] | null> {
  if (!(await localOsmStatus())) return null;
  const flag = sql.raw(FLAG[category]);
  const db = await getDb();
  const res = await db.execute<OsmRow>(sql`
    SELECT osm_type, osm_id, tags, ST_Y(geog::geometry) AS lat, ST_X(geog::geometry) AS lng
      FROM osm_places
     WHERE ${flag}
       AND ST_DWithin(geog, ST_SetSRID(ST_MakePoint(${city.lng}, ${city.lat}), 4326)::geography, ${radiusFor(city)})
     LIMIT ${MAX_ROWS}`);
  const elements = res.rows.map(rowToElement).filter((e): e is Element => e !== null);
  return pickPlaces(elements, category);
}

/** Tek yer (yer sayfası, plan); yerel veri yoksa ya da yer bulunamazsa undefined */
export async function localPlace(osmType: OsmType, osmId: number): Promise<Place | undefined> {
  if (!(await localOsmStatus())) return undefined;
  const db = await getDb();
  const res = await db.execute<OsmRow>(sql`
    SELECT osm_type, osm_id, tags, ST_Y(geog::geometry) AS lat, ST_X(geog::geometry) AS lng
      FROM osm_places WHERE osm_type = ${osmType} AND osm_id = ${osmId}`);
  const el = res.rows[0] ? rowToElement(res.rows[0]) : null;
  return (el && toPlace(el)) || undefined;
}
