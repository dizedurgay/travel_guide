/**
 * Veritabanı yedeği ve geri yükleme. pg_dump/pg_restore, sunucuyla aynı sürümdeki PostGIS imajından
 * çalıştırılır: bilgisayarda yalnızca Docker gerekir.
 *
 *   npm run db:backup                     → backups/travel_guide-YYYYMMDD-HHMM.dump
 *   npm run db:restore -- backups/x.dump  → yedeği DATABASE_URL'deki veritabanına geri yükler
 *
 * osm_places / osm_import tablolarının verisi yedeğe girmez (npm run osm:import ile yeniden üretilir).
 * DATABASE_URL yoksa yerel Docker veritabanı kullanılır.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const IMAGE = "postgis/postgis:17-3.5";
const root = path.resolve(import.meta.dirname, "..");
const DEFAULT_URL = "postgres://travel:travel@localhost:5432/travel_guide";

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnvFile(path.join(root, ".env.local"));
loadEnvFile(path.join(root, ".env"));

const url = process.env.DATABASE_URL?.trim() || DEFAULT_URL;
// Konteynerin içinden bilgisayardaki veritabanına ulaşmak için localhost → host.docker.internal
const dockerUrl = url.replace(/@(localhost|127\.0\.0\.1)([:/])/, "@host.docker.internal$2");
const safe = url.replace(/\/\/([^:@/]+):[^@/]*@/, "//$1:***@");

const [mode, file] = process.argv.slice(2);

function run(args, { input, output } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn("docker", args, { stdio: [input ? "pipe" : "ignore", output ? "pipe" : "inherit", "inherit"] });
    if (input) fs.createReadStream(input).pipe(p.stdin);
    if (output) p.stdout.pipe(fs.createWriteStream(output));
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`docker çıkış kodu ${code}`))));
  });
}

if (mode === "backup") {
  const dir = path.join(root, "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  const out = path.join(dir, `travel_guide-${stamp}.dump`);
  console.log(`Yedekleniyor: ${safe}`);
  try {
    await run(
      ["run", "--rm", IMAGE, "pg_dump", "-Fc", "--no-owner", "--exclude-table-data=osm_places", "--exclude-table-data=osm_import", dockerUrl],
      { output: out },
    );
  } catch (err) {
    fs.rmSync(out, { force: true });
    console.error(`Yedek alınamadı: ${err.message}`);
    process.exit(1);
  }
  console.log(`Yedek: ${path.relative(root, out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
} else if (mode === "restore") {
  if (!file || !fs.existsSync(file)) {
    console.error("Kullanım: npm run db:restore -- backups/travel_guide-....dump");
    process.exit(1);
  }
  console.log(`Geri yükleniyor: ${file} → ${safe}`);
  console.log("Dikkat: yedekteki tablolar hedefteki aynı adlı tabloların yerine geçer.");
  try {
    await run(["run", "--rm", "-i", IMAGE, "pg_restore", "--clean", "--if-exists", "--no-owner", "-d", dockerUrl], { input: file });
  } catch (err) {
    console.error(`Geri yükleme hata verdi: ${err.message}`);
    process.exit(1);
  }
  console.log("Tamam. OSM verisi yedekte yok: gerekirse npm run osm:import");
} else {
  console.error("Kullanım: node scripts/db-backup.mjs backup | restore <dosya>");
  process.exit(1);
}
