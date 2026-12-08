/** PWA web app manifest (her dil için ayrı start_url; iki dilde tek uygulama: aynı id) */

export const APP_NAME = "Travel Guide";
export const THEME_COLOR = "#0b0d10";

export type ManifestIcon = { src: string; sizes: string; type: string; purpose: "any" | "maskable" };

export type WebAppManifest = {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  dir: "ltr";
  start_url: string;
  scope: string;
  display: "standalone";
  orientation: "any";
  theme_color: string;
  background_color: string;
  categories: string[];
  icons: ManifestIcon[];
};

export const MANIFEST_ICONS: ManifestIcon[] = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

export function buildManifest(locale: string, description: string): WebAppManifest {
  return {
    // Aynı id: kullanıcı TR ya da EN'den yüklese de tek uygulama olur
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description,
    lang: locale,
    dir: "ltr",
    start_url: `/${locale}`,
    // Uygulama içinde dil değiştirince tarayıcı çubuğu açılmasın diye kapsam tüm site
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: THEME_COLOR,
    background_color: THEME_COLOR,
    categories: ["travel", "navigation"],
    icons: MANIFEST_ICONS,
  };
}
