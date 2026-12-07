"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Category } from "@/lib/types";

const pretty = (s: string) => {
  const v = s.trim().replace(/_/g, " ");
  return v.charAt(0).toUpperCase() + v.slice(1);
};

/**
 * OSM türünü (castle, pub, "castle;ruins" …) kullanıcının diline çevirir. Çevirisi olmayan türde
 * ham İngilizce değer yerine kategori adı ("Tarihi yer", "Kafe", "Bar") gösterilir.
 */
export function useKindLabel() {
  const t = useTranslations("kinds");
  const tf = useTranslations("kindFallback");
  const locale = useLocale();
  return (kind: string, category?: Category) => {
    const parts = kind.split(";").map((k) => k.trim().toLowerCase()).filter(Boolean);
    const known = parts.filter((k) => t.has(k)).map((k) => t(k));
    if (known.length) return [...new Set(known)].join(", ");
    if (category) return tf(category);
    return locale === "en" ? pretty(parts[0] ?? kind) : tf("historic");
  };
}

/**
 * OSM mutfak değerleri ("coffee_shop;italian") → çevrilmiş liste. Türkçede çevirisi olmayan değerler
 * gizlenir (İngilizce ham değer gösterilmesin); İngilizcede okunur hale getirilir.
 */
export function useCuisineLabel() {
  const t = useTranslations("cuisines");
  const locale = useLocale();
  return (cuisine: string | undefined): string | null => {
    if (!cuisine) return null;
    const out = cuisine
      .split(/[;,]/)
      .map((c) => c.trim().toLowerCase().replace(/\s+/g, "_"))
      .filter(Boolean)
      .map((c) => (t.has(c) ? t(c) : locale === "en" ? pretty(c) : null))
      .filter((c): c is string => !!c);
    return out.length ? [...new Set(out)].join(", ") : null;
  };
}
