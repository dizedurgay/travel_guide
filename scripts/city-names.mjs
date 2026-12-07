/**
 * Şehirlerin Türkçe adlarını Wikidata'dan çeker (GeoNames kimliği, P1566 üzerinden) ve
 * data/city-names-tr.json dosyasına yazar: { "<geonamesId>": "Münih", ... }
 * Yalnızca GeoNames adından farklı olanlar kaydedilir (ör. Istanbul → İstanbul, Munich → Münih).
 *
 * Kullanım:  npm run build:city-names        (yarıda kalırsa tekrar çalıştır: kaldığı yerden devam eder)
 *            npm run build:city-names -- --fresh   (baştan)
 * build:data'dan sonra da çalıştır.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const UA = process.env.HTTP_USER_AGENT?.trim() || "TravelGuide/0.1 (open-source travel guide demo; Next.js)";
const BATCH = 250;

const { cities } = JSON.parse(fs.readFileSync(path.join(root, "data", "cities.json"), "utf8"));
const byId = new Map(cities.map((r) => [String(r[0]), r]));
const ids = [...byId.keys()];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function query(batch, attempt = 0) {
  const values = batch.map((id) => `"${id}"`).join(" ");
  const sparql = `SELECT ?gn ?label WHERE {
    VALUES ?gn { ${values} }
    ?item wdt:P1566 ?gn ; rdfs:label ?label .
    FILTER(LANG(?label) = "tr")
  }`;
  const res = await fetch("https://query.wikidata.org/sparql", {
    method: "POST",
    headers: {
      "User-Agent": UA,
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ query: sparql }).toString(),
    signal: AbortSignal.timeout(60_000),
  }).catch((err) => ({ ok: false, status: err.message }));
  if (!res.ok) {
    if (attempt < 4) {
      await sleep(3000 * 2 ** attempt);
      return query(batch, attempt + 1);
    }
    throw new Error(`Wikidata HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.results.bindings.map((b) => [b.gn.value, b.label.value]);
}

const outFile = path.join(root, "data", "city-names-tr.json");
const progressFile = path.join(root, "data", ".city-names-progress.json");
const fresh = process.argv.includes("--fresh");
const resume = !fresh && fs.existsSync(progressFile) ? JSON.parse(fs.readFileSync(progressFile, "utf8")) : null;
const out = resume?.out ?? {};
let failed = 0;
const save = (next) => {
  fs.writeFileSync(outFile, JSON.stringify(out));
  if (next < ids.length) fs.writeFileSync(progressFile, JSON.stringify({ next, out }));
  else fs.rmSync(progressFile, { force: true });
};
if (resume) console.log(`Kaldığı yerden devam: ${resume.next}/${ids.length}`);
for (let i = resume?.next ?? 0; i < ids.length; i += BATCH) {
  const batch = ids.slice(i, i + BATCH);
  try {
    for (const [gn, label] of await query(batch)) {
      const row = byId.get(gn);
      // Aynı GeoNames kimliğine bağlı birden fazla kayıt olabilir: ilkini tut
      if (row && !out[gn] && label !== row[1] && label.length < 60 && !label.includes("(")) out[gn] = label;
    }
  } catch (err) {
    failed += batch.length;
    console.warn(`  grup ${i / BATCH + 1} atlandı: ${err.message}`);
  }
  save(i + BATCH); // yarıda kesilirse kaldığı yerden devam edebilsin
  if ((i / BATCH) % 10 === 0) {
    console.log(`${Math.min(i + BATCH, ids.length)}/${ids.length} şehir · ${Object.keys(out).length} Türkçe ad`);
  }
  await sleep(400); // Wikidata kullanım kuralları: istekleri yavaş ve sıralı gönder
}
save(ids.length);
console.log(`data/city-names-tr.json: ${Object.keys(out).length} ad yazıldı${failed ? `, ${failed} şehir alınamadı` : ""}.`);
for (const id of ["745044", "2867714", "2761369", "264371", "3169070", "524901", "360630", "2643743"]) {
  if (out[id]) console.log(`  ${byId.get(id)?.[1]} → ${out[id]}`);
}
