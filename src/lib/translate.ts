import "server-only";
import { createHash } from "node:crypto";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { cached, DAY, peek, setCache } from "./cache";
import { fetchJson } from "./http";
import { cleanOutput, NLLB_CODES, splitSentences } from "./translate-text";
import { fetchWikiInfos, fetchWikiSummary } from "./wiki";

/**
 * Yerel makine çevirisi: Vikipedi özetlerini (Türkçe maddesi olmayan yerler için) projenin içinde,
 * dış servise gitmeden çevirir. Model: NLLB-200 (distilled 600M, quantized ONNX), data/models/.
 */
const MODEL = process.env.TRANSLATION_MODEL || "Xenova/nllb-200-distilled-600M";
const DISABLED = process.env.TRANSLATION === "off";
const KEY_VERSION = "v1";

type Pending = { resolve: (out: string[]) => void; reject: (err: Error) => void };

const g = globalThis as unknown as {
  __tgTranslator?: Promise<TranslatorWorker | null>;
  __tgTranslateJobs?: Map<string, { status: "pending" | "error"; startedAt: number }>;
};

type TranslatorWorker = { run: (sentences: string[], src: string, tgt: string) => Promise<string[]> };

/**
 * Model ayrı bir worker thread'de çalışır (scripts/translate-worker.mjs): çeviri sürerken sunucu
 * diğer istekleri bekletmez. Worker bir kez başlatılır; model ilk seferde indirilir.
 * Yüklenemezse null döner ve çeviri devre dışı kalır.
 */
function translator(): Promise<TranslatorWorker | null> {
  if (DISABLED) return Promise.resolve(null);
  g.__tgTranslator ??= new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(path.join(process.cwd(), "scripts", "translate-worker.mjs"), {
        workerData: { model: MODEL, cacheDir: path.join(process.cwd(), "data", "models") },
      });
    } catch (err) {
      console.error("[translate] worker başlatılamadı:", (err as Error).message);
      return resolve(null);
    }
    worker.unref();
    const pending = new Map<number, Pending>();
    let seq = 0;
    const t0 = Date.now();
    const api: TranslatorWorker = {
      run: (sentences, src, tgt) =>
        new Promise((res, rej) => {
          const id = ++seq;
          pending.set(id, { resolve: res, reject: rej });
          worker.postMessage({ id, sentences, src, tgt });
        }),
    };
    worker.on("message", (msg: { type?: string; id?: number; out?: string[]; error?: string }) => {
      if (msg.type === "ready") {
        console.log(`[translate] model hazır (${Math.round((Date.now() - t0) / 1000)} sn)`);
        return resolve(api);
      }
      if (msg.type === "load-error") {
        console.error("[translate] model yüklenemedi:", msg.error);
        g.__tgTranslator = undefined; // sonraki istek yeniden denesin
        worker.terminate();
        return resolve(null);
      }
      const p = msg.id != null ? pending.get(msg.id) : undefined;
      if (!p) return;
      pending.delete(msg.id!);
      if (msg.error) p.reject(new Error(msg.error));
      else p.resolve(msg.out ?? []);
    });
    worker.on("error", (err) => {
      console.error("[translate] worker hatası:", err.message);
      for (const p of pending.values()) p.reject(err);
      pending.clear();
      g.__tgTranslator = undefined;
      resolve(null);
    });
  });
  return g.__tgTranslator;
}

const keyFor = (text: string, from: string, to: string) =>
  `tr:${KEY_VERSION}:${from}-${to}:${createHash("sha1").update(text).digest("hex")}`;

export function canTranslate(from: string, to: string): boolean {
  return !DISABLED && from !== to && !!NLLB_CODES[from] && !!NLLB_CODES[to];
}

/** Önbellekte hazır çeviri varsa döndürür (model çalıştırmaz) */
export async function cachedTranslation(text: string, from: string, to: string): Promise<string | null> {
  const hit = await peek<string>(keyFor(text, from, to), Infinity).catch(() => null);
  return hit?.value ?? null;
}

/** Metni çevirir ve önbelleğe yazar; model yoksa null */
export async function translateText(text: string, from: string, to: string): Promise<string | null> {
  if (!canTranslate(from, to)) return null;
  const key = keyFor(text, from, to);
  const hit = await peek<string>(key, Infinity).catch(() => null);
  if (hit) return hit.value;
  const t = await translator();
  if (!t) return null;
  // Worker mesajları sırayla işler: istekler kendiliğinden kuyruğa girer
  const parts = await t.run(splitSentences(text), NLLB_CODES[from], NLLB_CODES[to]);
  const out = parts.map(cleanOutput).filter(Boolean).join(" ");
  if (!out) return null;
  await setCache(key, out);
  return out;
}

// ---------- Yer özetleri ----------

export type SummaryTranslation =
  | { status: "ready"; text: string; sourceLang: string; url: string }
  | { status: "pending" }
  | { status: "none" }; // çevrilecek metin yok ya da model kullanılamıyor

/** Wikidata'daki kısa tanım (ör. "Roma'da antik amfitiyatro"); yoksa null */
export async function wikidataDescription(qid: string, lang: string): Promise<string | null> {
  if (!/^Q\d+$/.test(qid)) return null;
  return cached(`wddesc:v1:${lang}:${qid}`, 30 * DAY, async () => {
    const data = await fetchJson<{ entities: Record<string, { descriptions?: Record<string, { value: string }> }> }>(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=descriptions&languages=${lang}&format=json`,
    );
    return data.entities[qid]?.descriptions?.[lang]?.value ?? null;
  }).catch(() => null);
}

async function sourceSummary(qid: string, lang: "tr" | "en") {
  const info = (await fetchWikiInfos([qid])).get(qid);
  if (!info) return null;
  const s = await fetchWikiSummary(info, lang);
  if (!s || s.lang === lang || !s.extract) return null;
  return s;
}

/**
 * Yerin özetinin çevirisi. Hazırsa döndürür; değilse çeviriyi arka planda başlatıp "pending" der
 * (istemci yoklar). Sayfa hiçbir zaman modeli beklemez.
 */
export async function summaryTranslation(qid: string, lang: "tr" | "en"): Promise<SummaryTranslation> {
  const s = await sourceSummary(qid, lang).catch(() => null);
  if (!s || !canTranslate(s.lang, lang)) return { status: "none" };
  const ready = await cachedTranslation(s.extract, s.lang, lang);
  if (ready) return { status: "ready", text: ready, sourceLang: s.lang, url: s.url };

  const jobs = (g.__tgTranslateJobs ??= new Map());
  const jobKey = `${qid}:${lang}`;
  const job = jobs.get(jobKey);
  if (job?.status === "error") {
    jobs.delete(jobKey);
    return { status: "none" };
  }
  if (!job) {
    jobs.set(jobKey, { status: "pending", startedAt: Date.now() });
    translateText(s.extract, s.lang, lang)
      .then((text) => (text ? jobs.delete(jobKey) : jobs.set(jobKey, { status: "error", startedAt: Date.now() })))
      .catch((err) => {
        console.warn("[translate]", (err as Error).message);
        jobs.set(jobKey, { status: "error", startedAt: Date.now() });
      });
  }
  return { status: "pending" };
}
