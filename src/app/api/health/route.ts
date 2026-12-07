import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { localOsmStatus } from "@/lib/osm-local";

export const dynamic = "force-dynamic";

/**
 * Barındırma servisinin sağlık kontrolü için: 200 = uygulama ve veritabanı çalışıyor, 503 = veritabanına
 * ulaşılamıyor. Hata ayrıntısı yanıta konmaz (sunucu günlüğüne yazılır).
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const db = await getDb();
    const res = await db.execute<{ id: string | null }>(sql`SELECT max(id) AS id FROM schema_migrations`);
    const osm = await localOsmStatus();
    return Response.json(
      {
        status: "ok",
        db: "ok",
        migration: res.rows[0]?.id ?? null,
        osm: osm ? { dataDate: osm.dataDate, places: osm.rows, importedAt: osm.importedAt } : null,
      },
      { headers },
    );
  } catch (err) {
    console.error("[health]", (err as Error).message);
    return Response.json({ status: "error", db: "unreachable" }, { status: 503, headers });
  }
}
