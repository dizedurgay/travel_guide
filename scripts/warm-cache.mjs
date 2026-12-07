// Popüler şehirlerin verisini kullanıcılar gelmeden önce önbelleğe alır.
// Uygulama çalışırken (npm run dev / npm start) başka bir terminalde:
//   npm run warm -- --country TR --top 10
//   npm run warm -- --country FR,IT,ES --top 5 --categories historic,cafe
// Ortak OSM sunucularını yormamak için şehirler sırayla işlenir.

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const BASE = opt("base", "http://localhost:3000");
const COUNTRIES = opt("country", "TR").toUpperCase().split(",");
const TOP = Number(opt("top", "10"));
const CATEGORIES = opt("categories", "historic,cafe,bar").split(",");
const MAX_WAIT_MS = 6 * 60_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function warm(city, category) {
  const url = `${BASE}/api/places?cityId=${encodeURIComponent(city.id)}&category=${category}`;
  const t0 = Date.now();
  while (Date.now() - t0 < MAX_WAIT_MS) {
    const res = await fetch(url);
    const body = await res.json().catch(() => ({}));
    if (res.status === 200) return { ok: true, count: body.places?.length ?? 0, stale: body.stale, ms: Date.now() - t0 };
    if (res.status === 503) return { ok: false, error: body.error ?? "upstream unavailable" };
    if (res.status !== 202) return { ok: false, error: `HTTP ${res.status}` };
    await sleep(4000);
  }
  return { ok: false, error: "timed out" };
}

let failed = 0;
for (const country of COUNTRIES) {
  const res = await fetch(`${BASE}/api/cities?country=${country}`).catch(() => null);
  if (!res?.ok) {
    console.error(`✗ ${country}: şehir listesi alınamadı (uygulama ${BASE} adresinde çalışıyor mu?)`);
    failed++;
    continue;
  }
  const { cities } = await res.json();
  for (const city of cities.slice(0, TOP)) {
    for (const category of CATEGORIES) {
      const r = await warm(city, category);
      const label = `${country} · ${city.name} · ${category}`;
      if (r.ok) console.log(`✓ ${label}: ${r.count} yer (${Math.round(r.ms / 1000)} sn${r.stale ? ", eski veri" : ""})`);
      else {
        failed++;
        console.log(`✗ ${label}: ${r.error}`);
      }
    }
  }
}
process.exitCode = failed ? 1 : 0;
