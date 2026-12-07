/** Yerelleştirilmiş adlar (saf, istemcide de çalışır) */

type Named = { name: string; names?: Partial<Record<"tr" | "en", string>> };

/** Şehir/yer adı: kullanıcının dilinde bir ad varsa o, yoksa yerel ad (özel isim) */
export function localName(item: Named, locale: string): string {
  return item.names?.[locale === "en" ? "en" : "tr"] ?? item.name;
}

/**
 * Vikipedi başlığından ad: "Ayasofya (müze)" → "Ayasofya", "Kolezyum" → "Kolezyum".
 * Başlık bir anlam ayrımı ya da liste sayfasıysa kullanılmaz.
 */
export function nameFromWikiTitle(title: string | undefined): string | undefined {
  if (!title) return undefined;
  const clean = title.replace(/\s*\([^)]*\)\s*$/, "").replace(/_/g, " ").trim();
  if (!clean || /^(liste|list of)\b/i.test(clean) || clean.includes(":")) return undefined;
  return clean;
}
