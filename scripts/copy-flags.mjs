// country-flag-icons (MIT) paketindeki 3:2 bayrak SVG'lerini public/flags altına kopyalar.
// Windows bayrak emojilerini göstermediği için arayüzde bu dosyalar kullanılır.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = path.join(path.dirname(require.resolve("country-flag-icons/package.json")), "3x2");
const dest = path.join(process.cwd(), "public", "flags");
fs.mkdirSync(dest, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(src)) {
  if (/^[A-Z]{2}\.svg$/.test(f)) {
    fs.copyFileSync(path.join(src, f), path.join(dest, f));
    n++;
  }
}
console.log(`${n} bayrak kopyalandı → public/flags`);
