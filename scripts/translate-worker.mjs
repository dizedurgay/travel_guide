/**
 * Çeviri modelini ayrı bir iş parçacığında (worker thread) çalıştırır; böylece model çalışırken
 * web sunucusu diğer istekleri bekletmez. src/lib/translate.ts tarafından başlatılır.
 *
 * Mesaj:  { id, sentences: string[], src, tgt }  →  { id, out: string[] } | { id, error }
 */
import { parentPort, workerData } from "node:worker_threads";
import { env, pipeline } from "@huggingface/transformers";

env.cacheDir = workerData.cacheDir;
env.allowLocalModels = false;

let translator = null;
let loadError = null;
const ready = pipeline("translation", workerData.model, { dtype: "q8" })
  .then((t) => {
    translator = t;
    parentPort.postMessage({ type: "ready" });
  })
  .catch((err) => {
    loadError = err;
    parentPort.postMessage({ type: "load-error", error: String(err?.message ?? err) });
  });

parentPort.on("message", async ({ id, sentences, src, tgt }) => {
  await ready;
  if (!translator) {
    parentPort.postMessage({ id, error: `model unavailable: ${loadError?.message ?? "unknown"}` });
    return;
  }
  try {
    const out = [];
    for (const s of sentences) {
      const r = await translator(s, { src_lang: src, tgt_lang: tgt, max_new_tokens: 400 });
      out.push(r[0]?.translation_text ?? "");
    }
    parentPort.postMessage({ id, out });
  } catch (err) {
    parentPort.postMessage({ id, error: String(err?.message ?? err) });
  }
});
