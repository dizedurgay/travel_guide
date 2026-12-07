/**
 * İngilizce → Türkçe çeviri modelini (NLLB-200, ~600 MB) önceden indirir ve bir deneme çevirisi yapar.
 * Uygulama modeli ilk çeviri isteğinde kendisi de indirir; bu script beklemeyi önceden halletmek içindir.
 *
 * Kullanım:  npm run model:download
 * Model:     data/models/ klasörüne iner (git'e girmez).
 */
import path from "node:path";
import { env, pipeline } from "@huggingface/transformers";

const root = path.resolve(import.meta.dirname, "..");
env.cacheDir = path.join(root, "data", "models");
env.allowLocalModels = false;

const MODEL = process.env.TRANSLATION_MODEL || "Xenova/nllb-200-distilled-600M";
console.log(`Model indiriliyor: ${MODEL} → ${env.cacheDir}`);
let last = "";
const t0 = Date.now();
const translator = await pipeline("translation", MODEL, {
  dtype: "q8",
  progress_callback: (p) => {
    if (p.status === "progress" && p.file) {
      const line = `${p.file}: %${Math.round(p.progress)}`;
      if (line !== last && Math.round(p.progress) % 10 === 0) console.log(line);
      last = line;
    }
  },
});
console.log(`Hazır (${Math.round((Date.now() - t0) / 1000)} sn). Deneme çevirisi:`);

const sample =
  "The Colosseum is an elliptical amphitheatre in the centre of the city of Rome, Italy. It is the largest ancient amphitheatre ever built.";
const t1 = Date.now();
const out = await translator(sample, { src_lang: "eng_Latn", tgt_lang: "tur_Latn", max_new_tokens: 256 });
console.log(`  EN: ${sample}`);
console.log(`  TR: ${out[0].translation_text}`);
console.log(`  (${Date.now() - t1} ms)`);
