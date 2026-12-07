import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { databaseUrl, poolMax } from "./config";
import { migrate } from "./migrate";
import * as schema from "./schema";

/**
 * PostgreSQL + PostGIS bağlantısı. Şema src/db/migrations altındaki sürümlü migration'larla kurulur;
 * uygulama açılışında bekleyenler otomatik uygulanır (dağıtımda ayrıca: npm run db:migrate).
 */
type Db = ReturnType<typeof drizzle<typeof schema>>;
const g = globalThis as unknown as {
  __tgDb?: { pool: Pool; db: Db; ready: Promise<void> };
  __tgDbMaintenance?: ReturnType<typeof setInterval>;
};

const MAINTENANCE_LOCK = 727002;
const MAINTENANCE_EVERY_MS = 24 * 60 * 60 * 1000;
/** Bu yaştan eski önbellek kayıtları silinir (en uzun okuma süresi 60 gün) */
const KV_MAX_AGE_SEC = 90 * 24 * 60 * 60;

/**
 * Tabloların sınırsız büyümemesi için günlük temizlik: süresi dolmuş oturumlar ve eski önbellek kayıtları.
 * Süresiz tutulan kayıtlara (çeviriler, Overpass sağlık kaydı) dokunulmaz. Birden fazla sunucu
 * çalışıyorsa yalnızca biri yapar (advisory lock).
 */
async function maintenance(pool: Pool) {
  const client = await pool.connect().catch(() => null);
  if (!client) return;
  try {
    const { rows } = await client.query<{ ok: boolean }>("SELECT pg_try_advisory_lock($1) AS ok", [MAINTENANCE_LOCK]);
    if (!rows[0]?.ok) return;
    try {
      const s = await client.query("DELETE FROM sessions WHERE expires_at < now()");
      const k = await client.query(
        `DELETE FROM kv_cache
          WHERE fetched_at < extract(epoch FROM now())::bigint - $1
            AND key NOT LIKE 'tr:%' AND key <> 'overpass:health'`,
        [KV_MAX_AGE_SEC],
      );
      if (s.rowCount || k.rowCount) {
        console.log(`[db] temizlik: ${s.rowCount ?? 0} eski oturum, ${k.rowCount ?? 0} eski önbellek kaydı silindi`);
      }
    } finally {
      await client.query("SELECT pg_advisory_unlock($1)", [MAINTENANCE_LOCK]).catch(() => {});
    }
  } catch (err) {
    console.warn("[db] temizlik yapılamadı:", (err as Error).message);
  } finally {
    client.release();
  }
}

function init() {
  const pool = new Pool({ connectionString: databaseUrl(), max: poolMax() });
  pool.on("error", (err) => console.error("[db] bağlantı hatası:", err.message));
  const db = drizzle(pool, { schema });
  const ready = (async () => {
    const client = await pool.connect().catch((err: Error) => {
      throw new Error(
        `Veritabanına bağlanılamadı (${err.message}). Yerelde: Docker Desktop açık mı? "npm run db:up" ile başlat. ` +
          `Yayında: DATABASE_URL doğru mu?`,
      );
    });
    try {
      await migrate(client);
    } finally {
      client.release();
    }
    if (!g.__tgDbMaintenance) {
      setTimeout(() => maintenance(pool), 60_000).unref();
      g.__tgDbMaintenance = setInterval(() => maintenance(pool), MAINTENANCE_EVERY_MS);
      g.__tgDbMaintenance.unref();
    }
  })();
  return { pool, db, ready };
}

/** Migration'ları uygulanmış veritabanını döndürür (dev modunda tek örnek) */
export async function getDb(): Promise<Db> {
  g.__tgDb ??= init();
  try {
    await g.__tgDb.ready;
  } catch (err) {
    // Bir sonraki istek yeniden denesin (ör. Docker sonradan açıldıysa)
    g.__tgDb.pool.end().catch(() => {});
    g.__tgDb = undefined;
    throw err;
  }
  return g.__tgDb.db;
}
