// PWA simgelerini Header'daki logodan (sarı kare + dünya) üretir → public/icons
//   node scripts/make-icons.mjs
// sharp, Next ile birlikte kurulu gelir; ek paket gerekmez. Üretilen PNG'ler depoya girer.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ACCENT = "#f5c518";
const INK = "#1a1400";
const OUT = path.join(process.cwd(), "public", "icons");

/**
 * @param {number} size  çıktı boyutu (px)
 * @param {number} globe dünyanın kaplayacağı oran (0–1)
 * @param {number} radius köşe yuvarlaklığı (boyuta oranla; 0 = tam kare)
 */
function svg(size, globe, radius) {
  const s = (size * globe) / 24; // logo 24 birimlik viewBox'ta çizili
  const offset = (size - 24 * s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${size * radius}" fill="${ACCENT}"/>
  <g transform="translate(${offset} ${offset}) scale(${s})" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round">
    <circle cx="12" cy="12" r="9"/>
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>
  </g>
</svg>`;
}

const ICONS = [
  // "any": yuvarlak köşeli kare, header'daki logo gibi
  { file: "icon-192.png", size: 192, globe: 0.62, radius: 0.22 },
  { file: "icon-512.png", size: 512, globe: 0.62, radius: 0.22 },
  // maskable: tam kare zemin, dünya %80'lik güvenli alanın içinde kalır
  { file: "icon-maskable-512.png", size: 512, globe: 0.5, radius: 0 },
  // iOS köşeleri kendisi yuvarlar
  { file: "apple-touch-icon.png", size: 180, globe: 0.6, radius: 0 },
];

fs.mkdirSync(OUT, { recursive: true });
for (const icon of ICONS) {
  await sharp(Buffer.from(svg(icon.size, icon.globe, icon.radius))).png().toFile(path.join(OUT, icon.file));
  console.log(`public/icons/${icon.file} (${icon.size}px)`);
}
