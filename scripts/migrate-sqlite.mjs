/**
 * Eski SQLite veritabanındaki (data/travel.db) önbellek ve oyları Docker'daki PostgreSQL'e bir kez kopyalar.
 * Önbellekte saatlerce toplanmış Overpass/Wikipedia verisi kaybolmasın diye.
 *
 * Kullanım:  npm run db:migrate-sqlite  [-- --file data/travel.db]
 * Önce:      npm run db:up  ve uygulamayı bir kez açıp tabloların oluşmasını sağla
 *            (ya da bu script tabloları kendisi oluşturur).
 * Tekrar çalıştırmak güvenlidir: var olan kayıtlar yalnızca SQLite'taki daha yeniyse güncellenir.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import pg from "pg";

const args = process.argv.slice(2);
const fileArg = args.indexOf("--file");
const file = path.resolve(fileArg >= 0 ? args[fileArg + 1] : "data/travel.db");
const url = process.env.DATABASE_URL || "postgres://travel:travel@localhost:5432/travel_guide";

if (!fs.existsSync(file)) {
  console.log(`SQLite dosyası yok (${file}); taşınacak veri yok.`);
  process.exit(0);
}

const lite = createClient({ url: `file:${file.split(path.sep).join("/")}` });
const pool = new pg.Pool({ connectionString: url, max: 2 });

try {
  await pool.query(`CREATE TABLE IF NOT EXISTS kv_cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, fetched_at BIGINT NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ratings (
     id SERIAL PRIMARY KEY, place_id TEXT NOT NULL, device_id TEXT NOT NULL,
     score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 10),
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS ratings_place_device ON ratings(place_id, device_id)`);

  // ---- kv_cache ----
  const cache = (await lite.execute("SELECT key, value, fetched_at FROM kv_cache")).rows;
  let n = 0;
  for (let i = 0; i < cache.length; i += 500) {
    const chunk = cache.slice(i, i + 500);
    const params = [];
    const values = chunk.map((r, j) => {
      params.push(r.key, r.value, Number(r.fetched_at));
      return `($${j * 3 + 1}, $${j * 3 + 2}, $${j * 3 + 3})`;
    });
    const res = await pool.query(
      `INSERT INTO kv_cache (key, value, fetched_at) VALUES ${values.join(",")}
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, fetched_at = excluded.fetched_at
       WHERE kv_cache.fetched_at < excluded.fetched_at`,
      params,
    );
    n += res.rowCount ?? 0;
  }
  console.log(`kv_cache: SQLite'ta ${cache.length} kayıt, PostgreSQL'e ${n} kayıt yazıldı.`);

  // ---- ratings ----
  const votes = (await lite.execute("SELECT place_id, device_id, score, created_at, updated_at FROM ratings")).rows;
  let m = 0;
  for (const r of votes) {
    const res = await pool.query(
      `INSERT INTO ratings (place_id, device_id, score, created_at, updated_at)
       VALUES ($1, $2, $3, to_timestamp($4), to_timestamp($5))
       ON CONFLICT (place_id, device_id) DO NOTHING`,
      [r.place_id, r.device_id, Number(r.score), Number(r.created_at), Number(r.updated_at)],
    );
    m += res.rowCount ?? 0;
  }
  console.log(`ratings: SQLite'ta ${votes.length} oy, PostgreSQL'e ${m} oy yazıldı.`);
} catch (err) {
  console.error("Taşıma başarısız:", err.message);
  if (/ECONNREFUSED|connect/i.test(err.message)) console.error('Docker Desktop açık mı? "npm run db:up" ile başlat.');
  process.exitCode = 1;
} finally {
  await pool.end();
  lite.close();
}
