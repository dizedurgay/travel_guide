import { createHash } from "node:crypto";
import type { ClientBase } from "pg";
import { MIGRATIONS } from "./migrations";

/** Uygulama açılışı ve migration'lar için ortak kilit (aynı anda başlayan süreçler çakışmasın) */
export const MIGRATION_LOCK = 727001;

export const checksum = (sql: string) => createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");

export type MigrateResult = { applied: string[]; current: string | null; unknown: string[] };

/**
 * Bekleyen migration'ları sırayla uygular. Her biri kendi transaction'ında çalışır; biri hata verirse
 * geri alınır ve sonrakiler çalışmaz. Uygulanmış bir dosya sonradan değiştirildiyse durur.
 */
export async function migrate(
  client: ClientBase,
  migrations = MIGRATIONS,
  log: (msg: string) => void = (m) => console.log(m),
): Promise<MigrateResult> {
  await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query<{ id: string; checksum: string }>("SELECT id, checksum FROM schema_migrations");
    const done = new Map(rows.map((r) => [r.id, r.checksum]));
    const applied: string[] = [];

    for (const m of migrations) {
      const sum = checksum(m.sql);
      const prev = done.get(m.id);
      if (prev) {
        if (prev !== sum) {
          throw new Error(
            `Migration ${m.id} veritabanına uygulandıktan sonra değiştirilmiş. ` +
              `Uygulanmış migration'ları değiştirme; değişikliği yeni bir migration dosyası olarak ekle.`,
          );
        }
        continue;
      }
      try {
        await client.query("BEGIN");
        await client.query(m.sql);
        await client.query("INSERT INTO schema_migrations (id, checksum) VALUES ($1, $2)", [m.id, sum]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw new Error(`Migration ${m.id} uygulanamadı: ${(err as Error).message}`);
      }
      applied.push(m.id);
      log(`[db] migration uygulandı: ${m.id}`);
    }

    // Veritabanı koddan yeni olabilir (ör. eski sürüme geri dönülmüş): durdurma, uyar
    const known = new Set(migrations.map((m) => m.id));
    const unknown = [...done.keys()].filter((id) => !known.has(id)).sort();
    if (unknown.length) log(`[db] uyarı: kodda olmayan migration'lar uygulanmış: ${unknown.join(", ")}`);

    const all = [...new Set([...done.keys(), ...applied])].sort();
    return { applied, current: all[all.length - 1] ?? null, unknown };
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK]).catch(() => {});
  }
}
