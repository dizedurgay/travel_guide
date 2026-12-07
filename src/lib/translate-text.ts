/** Çeviri için saf yardımcılar (test edilir) */

/** Vikipedi dil kodu → NLLB-200 dil kodu (özet İngilizce değilse de çevrilebilsin) */
export const NLLB_CODES: Record<string, string> = {
  en: "eng_Latn",
  tr: "tur_Latn",
  de: "deu_Latn",
  fr: "fra_Latn",
  it: "ita_Latn",
  es: "spa_Latn",
  pt: "por_Latn",
  nl: "nld_Latn",
  pl: "pol_Latn",
  ru: "rus_Cyrl",
  uk: "ukr_Cyrl",
  el: "ell_Grek",
  ar: "arb_Arab",
  fa: "pes_Arab",
  ja: "jpn_Jpan",
  zh: "zho_Hans",
  ko: "kor_Hang",
  cs: "ces_Latn",
  sv: "swe_Latn",
  hu: "hun_Latn",
  ro: "ron_Latn",
  bg: "bul_Cyrl",
  hr: "hrv_Latn",
  sr: "srp_Cyrl",
  ca: "cat_Latn",
  da: "dan_Latn",
  fi: "fin_Latn",
  no: "nob_Latn",
  he: "heb_Hebr",
  ka: "kat_Geor",
  hy: "hye_Armn",
  az: "azj_Latn",
};

// Cümle sonu sayılmayan kısaltmalar (St. Peter, Mt. Fuji, c. 1500 …)
const ABBREV = /\b(?:St|Mt|Dr|Mr|Mrs|Ms|Prof|Jr|Sr|ca|c|approx|vs|etc|e\.g|i\.e|No|Nos|Fig|Ave|Blvd|Rd)\.$/i;

/**
 * Metni cümlelere böler. Model uzun girdide cümle atlayabildiği için her cümle ayrı çevrilir.
 * Çok uzun cümleler noktalı virgülde ikiye ayrılır.
 */
export function splitSentences(text: string, maxLen = 400): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  // Noktalama + boşluk + büyük harf/rakam/tırnak: cümle sınırı adayı ("3.5" gibi ondalıklar bölünmez)
  const pieces = clean.split(/(?<=[.!?]["')\]]?)\s+(?=[\p{Lu}\d"'(\[])/u);
  const parts: string[] = [];
  for (const p of pieces) {
    const prev = parts[parts.length - 1];
    // "St. Peter", "c. 1500" gibi kısaltmalardan sonra cümle bitmez
    if (prev && ABBREV.test(prev)) parts[parts.length - 1] = `${prev} ${p}`;
    else parts.push(p);
  }
  return parts.flatMap((s) => (s.length > maxLen ? s.split(/(?<=;)\s+/) : [s])).filter(Boolean);
}

/** Model çıktısındaki tekrarlanan kelime döngülerini ("ve ve ve ve") temizler */
export function cleanOutput(text: string): string {
  return text
    .replace(/\b(\p{L}+)(?:\s+\1\b){2,}/gu, "$1")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
