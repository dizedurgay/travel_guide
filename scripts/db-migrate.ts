/**
 * Bekleyen veritabanı migration'larını uygular (uygulama açılışında da otomatik çalışır).
 * Dağıtımda yeni sürümü başlatmadan önce çalıştır:  DATABASE_URL=... npm run db:migrate
 */
import pg from "pg";
import { databaseUrl } from "../src/db/config";
import { migrate } from "../src/db/migrate";

for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(f); // ortamda zaten tanımlı olanların üzerine yazmaz
  } catch {}
}

async function main() {
  const url = databaseUrl();
  const client = new pg.Client({ connectionString: url });
  const safe = url.replace(/\/\/([^:@/]+):[^@/]*@/, "//$1:***@");

  try {
    await client.connect();
  } catch (err) {
    console.error(
      `Veritabanına bağlanılamadı (${safe}): ${(err as Error).message}`,
    );
    console.error('Yerelde Docker Desktop açık mı? "npm run db:up"');
    process.exit(1);
  }
  try {
    const r = await migrate(client);
    console.log(
      r.applied.length
        ? `${r.applied.length} migration uygulandı.`
        : "Veritabanı güncel.",
      `Sürüm: ${r.current ?? "-"}`,
    );
  } catch (err) {
    console.error((err as Error).message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
