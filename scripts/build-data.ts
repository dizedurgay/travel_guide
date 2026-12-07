/**
 * Ham veri dosyalarını uygulamanın kullandığı sade formatlara dönüştürür.
 *
 * Kullanım:
 *   npx tsx scripts/build-data.ts <cities15000.txt> <ne_110m_countries.geojson>
 *
 * Çıktılar:
 *   data/cities.json               (sunucu tarafında okunur, istemciye tamamı gönderilmez)
 *   public/data/countries.geojson  (3D dünya için sadeleştirilmiş ülke sınırları)
 *
 * Kaynaklar: GeoNames (CC BY 4.0), Natural Earth (public domain).
 */
import fs from "node:fs";
import path from "node:path";

const [citiesPath, countriesPath] = process.argv.slice(2);
if (!citiesPath || !countriesPath) {
  console.error("Usage: tsx scripts/build-data.ts <cities15000.txt> <countries.geojson>");
  process.exit(1);
}

const root = path.resolve(__dirname, "..");

// ---------- Şehirler ----------
// GeoNames sütunları: 0 id, 1 name, 2 asciiname, 3 alternatenames, 4 lat, 5 lng,
// 6 feature class, 7 feature code, 8 country, ..., 14 population, ..., 17 timezone
const LATIN = /^[\p{Script=Latin}\s'’.\-]+$/u;
const timezones: string[] = [];
const tzIndex = new Map<string, number>();

type CityRow = [
  id: number,
  name: string,
  ascii: string,
  lat: number,
  lng: number,
  country: string,
  population: number,
  tz: number,
  alt: string[],
];

const cities: CityRow[] = [];
for (const line of fs.readFileSync(citiesPath, "utf8").split("\n")) {
  if (!line.trim()) continue;
  const c = line.split("\t");
  const featureCode = c[7];
  // Mahalle/semt kayıtlarını (PPLX) atla, sadece yerleşim yerleri kalsın
  if (featureCode === "PPLX" || featureCode === "PPLH") continue;
  const population = Number(c[14]) || 0;
  const tz = c[17];
  if (!tzIndex.has(tz)) {
    tzIndex.set(tz, timezones.length);
    timezones.push(tz);
  }
  // Büyük şehirler için Latin alfabeli alternatif adlar (ör. "Münih", "Viyana") aramaya eklenir
  let alt: string[] = [];
  if (population >= 100_000 && c[3]) {
    const seen = new Set([c[1].toLowerCase(), c[2].toLowerCase()]);
    alt = c[3]
      .split(",")
      .filter((n) => n.length > 2 && n.length < 40 && LATIN.test(n))
      .filter((n) => {
        const k = n.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 120);
  }
  cities.push([
    Number(c[0]),
    c[1],
    c[2],
    Math.round(Number(c[4]) * 1e4) / 1e4,
    Math.round(Number(c[5]) * 1e4) / 1e4,
    c[8],
    population,
    tzIndex.get(tz)!,
    alt,
  ]);
}
cities.sort((a, b) => b[6] - a[6]);

fs.mkdirSync(path.join(root, "data"), { recursive: true });
fs.writeFileSync(
  path.join(root, "data", "cities.json"),
  JSON.stringify({ timezones, cities }),
);
console.log(`cities.json: ${cities.length} şehir, ${timezones.length} saat dilimi`);

// ---------- Ülkeler ----------
type Feature = {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown };
};
const geo = JSON.parse(fs.readFileSync(countriesPath, "utf8")) as { features: Feature[] };

const round = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(round) : typeof v === "number" ? Math.round(v * 1000) / 1000 : v;

const features = geo.features.map((f) => {
  const p = f.properties;
  const iso = p.ISO_A2 !== "-99" ? p.ISO_A2 : p.ISO_A2_EH;
  return {
    type: "Feature",
    properties: {
      iso: iso === "-99" ? null : iso,
      en: p.NAME_EN ?? p.NAME,
      tr: p.NAME_TR ?? p.NAME_EN ?? p.NAME,
      lat: p.LABEL_Y,
      lng: p.LABEL_X,
    },
    geometry: { type: f.geometry.type, coordinates: round(f.geometry.coordinates) },
  };
});

fs.mkdirSync(path.join(root, "public", "data"), { recursive: true });
fs.writeFileSync(
  path.join(root, "public", "data", "countries.geojson"),
  JSON.stringify({ type: "FeatureCollection", features }),
);
console.log(`countries.geojson: ${features.length} ülke`);
