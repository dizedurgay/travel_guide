/**
 * Puan hesapları. Saf fonksiyonlar: sunucu, istemci ve testlerden kullanılabilir.
 */

/** Wiki skorunun normalizasyon sabitleri */
export const WIKI = {
  /** 60 günde bu kadar görüntülenme = 0, PV_MAX = tam puan (log ölçeği) */
  PV_MIN: 10,
  PV_MAX: 1_000_000,
  /** Bu kadar dilde maddesi olan yer tam puan alır (log ölçeği) */
  SITELINKS_MAX: 150,
  PV_WEIGHT: 0.7,
  SITELINK_WEIGHT: 0.3,
} as const;

/** IMDb tarzı Bayes ortalamasında "güven eşiği": bu kadar oydan sonra kullanıcı puanı ağır basar */
export const BAYES_M = 5;
/** Hiç veri olmadığında kullanılan nötr puan */
export const NEUTRAL = 5;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const round1 = (x: number) => Math.round(x * 10) / 10;

export function wikiScore(pageviews: number, sitelinks: number): number {
  const pv = clamp01(
    (Math.log10(Math.max(pageviews, 0) + 1) - Math.log10(WIKI.PV_MIN)) /
      (Math.log10(WIKI.PV_MAX) - Math.log10(WIKI.PV_MIN)),
  );
  const sl = clamp01(Math.log10(Math.max(sitelinks, 0) + 1) / Math.log10(WIKI.SITELINKS_MAX + 1));
  return round1(10 * (WIKI.PV_WEIGHT * pv + WIKI.SITELINK_WEIGHT * sl));
}

/**
 * Bir Wikidata kaydının Wiki skoru. Hiç Wikipedia maddesi yoksa ya da kayıt bir yer değilse
 * (ör. türbeye yazılmış kişi kaydı) skor yoktur: null.
 */
export function wikiScoreFor(
  info: { pageviews: number; sitelinks: number; isPlace?: boolean } | undefined,
): number | null {
  if (!info || info.isPlace === false || info.sitelinks < 1) return null;
  return wikiScore(info.pageviews, info.sitelinks);
}

/** Kategori ortalamasının anlamlı sayılması için gereken en az Wiki skorlu yer sayısı */
export const MIN_FOR_MEAN = 5;

/**
 * Birleşik puan: B = v/(v+m)·R + m/(v+m)·C
 * R kullanıcı ortalaması, v oy sayısı, C önsel puan (yerin Wiki skoru ya da kategori ortalaması).
 */
export function bayesian(userAvg: number | null, votes: number, prior: number, m = BAYES_M): number {
  if (!votes || userAvg == null) return round1(prior);
  return round1((votes / (votes + m)) * userAvg + (m / (votes + m)) * prior);
}

/** Bir listedeki yerlerin önsel puanı: Wiki skoru, yoksa listedeki Wiki skorlarının ortalamasının biraz altı */
export function priorFor(wiki: number | null, categoryMean: number | null): number {
  if (wiki != null) return wiki;
  // Wiki kaydı olmayan yerler, kaydı olanların ortalamasının üstüne çıkmasın diye bir miktar düşürülür
  if (categoryMean != null) return Math.max(3, categoryMean - 1.5);
  return NEUTRAL;
}

/** Ortalama; MIN_FOR_MEAN'den az değer varsa null */
export function mean(values: number[], min = MIN_FOR_MEAN): number | null {
  return values.length >= min ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
