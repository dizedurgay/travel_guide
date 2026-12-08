/**
 * Ülke araması (saf fonksiyonlar; sunucuda ve testlerde kullanılır).
 */
import { fold } from "./text";

export type CountryEntry = {
  iso: string;
  names: { tr: string; en: string };
  /** Ek arama adları (ör. Natural Earth'teki "Turkey", resmi adlar) */
  aliases?: string[];
  lat: number;
  lng: number;
};

export type CountryIndex = { entry: CountryEntry; keys: string[]; words: string[] }[];

export type CountrySearchResult = {
  iso: string;
  name: string;
  lat: number;
  lng: number;
};

/** Mobil görünümdeki ülke listesi satırı; keys: süzmede kullanılan (aksansız, küçük harf) adlar */
export type CountryListItem = { iso: string; name: string; keys: string[] };

/** Tüm ülkeler, o dilin alfabesine göre (TR'de Ç, C'den sonra; Ö, O'dan sonra gelir) */
export function listCountryEntries(entries: CountryEntry[], lang: "tr" | "en"): CountryListItem[] {
  const collator = new Intl.Collator(lang);
  return entries
    .map((e) => ({
      iso: e.iso,
      name: e.names[lang],
      keys: [...new Set([e.names.tr, e.names.en, ...(e.aliases ?? []), e.iso].map(fold))],
    }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

/** Listede süzme: adın (ya da diğer dildeki adın) herhangi bir yerinde geçen ya da ISO kodu */
export function filterCountryList(items: CountryListItem[], query: string): CountryListItem[] {
  const q = fold(query);
  if (!q) return items;
  return items.filter((i) => i.keys.some((k) => k.includes(q)));
}

export function buildCountryIndex(entries: CountryEntry[]): CountryIndex {
  return entries.map((entry) => {
    const keys = [...new Set([entry.names.tr, entry.names.en, ...(entry.aliases ?? [])].map(fold))];
    const words = [...new Set(keys.flatMap((k) => k.split(/[\s\-–,()]+/).filter((w) => w.length > 1)))];
    return { entry, keys, words };
  });
}

/** Tam eşleşme / ISO kodu > ad başı eşleşmesi > kelime başı eşleşmesi (ör. "kore" → "Güney Kore") */
export function searchCountryIndex(
  index: CountryIndex,
  query: string,
  lang: "tr" | "en",
  limit = 3,
): CountrySearchResult[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const scored: { e: CountryEntry; score: number }[] = [];
  for (const { entry, keys, words } of index) {
    let score = 0;
    if (keys.includes(q) || entry.iso.toLowerCase() === q) score = 3;
    else if (keys.some((k) => k.startsWith(q))) score = 2;
    else if (q.length >= 3 && words.some((w) => w.startsWith(q))) score = 1;
    if (score) scored.push({ e: entry, score });
  }
  scored.sort((a, b) => b.score - a.score || a.e.names[lang].length - b.e.names[lang].length);
  return scored.slice(0, limit).map(({ e }) => ({ iso: e.iso, name: e.names[lang], lat: e.lat, lng: e.lng }));
}
