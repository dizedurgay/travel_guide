export const CATEGORIES = ["historic", "cafe", "bar"] as const;
export type Category = (typeof CATEGORIES)[number];

export type OsmType = "node" | "way" | "relation";

export type City = {
  /** GeoNames şehirleri için sayısal id ("745044"), Nominatim sonuçları için "osm-r-123" */
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  population: number;
  timezone: string;
  /** Yerelleştirilmiş ad (ör. tr: "Münih"); yoksa name kullanılır */
  names?: Partial<Record<"tr" | "en", string>>;
};

export type Place = {
  /** "node/123" biçiminde OSM kimliği; puanlar bu anahtarla tutulur */
  id: string;
  osmType: OsmType;
  osmId: number;
  name: string;
  /** Kullanıcının diline göre isim varsa (name:tr / name:en) */
  names: Partial<Record<"tr" | "en", string>>;
  category: Category;
  /** OSM'deki alt tür: castle, museum, cafe, pub ... */
  kind: string;
  lat: number;
  lng: number;
  openingHours?: string;
  wikidata?: string;
  wikipedia?: string;
  website?: string;
  phone?: string;
  address?: string;
  cuisine?: string;
  /** Etiket zenginliği: Overpass sonucunu kırparken kullanılır */
  richness: number;
};

export type WikiInfo = {
  wikidata: string;
  /** Son 60 günde Wikipedia sayfa görüntülenmesi */
  pageviews: number;
  /** Kaç farklı dilde Wikipedia maddesi olduğu */
  sitelinks: number;
  thumb?: string;
  titles: Partial<Record<"tr" | "en", string>>;
  /** Pageview'ların sayıldığı viki (ör. "en.wikipedia") ve başlık */
  wiki?: string;
  title?: string;
  /** Wikidata kaydı coğrafi bir yer mi (koordinatı var mı)? false ise skor hesaplanmaz */
  isPlace?: boolean;
};

export type RatingSummary = {
  avg: number | null;
  count: number;
};

export type RankedPlace = Place & {
  wikiScore: number | null;
  thumb?: string;
  user: RatingSummary;
  combined: number;
};

export type CitySearchResult = {
  id: string;
  name: string;
  names?: Partial<Record<"tr" | "en", string>>;
  country: string;
  detail?: string;
  population?: number;
  lat: number;
  lng: number;
  source: "geonames" | "osm";
};
