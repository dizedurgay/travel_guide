/* Travel Guide service worker (elle yazılmış, ek paket yok; Next'in PWA rehberindeki yöntem).
 *
 * Kurallar (tests/sw.test.ts bu tabloyu denetler):
 *   GET dışı istekler (giriş, oy, plan)  → dokunulmaz
 *   /api/*                                → dokunulmaz, ASLA önbelleğe alınmaz
 *   RSC istekleri (Next istemci geçişleri) → dokunulmaz; çevrimdışıyken Next tam sayfa geçişe döner
 *   /_next/static/* (adı hash'li)          → önce önbellek
 *   /flags, /icons, /data, /textures, ...  → önbellekten göster, arkada tazele
 *   /tr, /en, /{dil}/city/*, /{dil}/place/* → önce ağ (4 sn), sonra önbellek, sonra çevrimdışı sayfası
 *   diğer sayfalar (hesap, planlar, giriş) → ağ; çevrimdışıysa çevrimdışı sayfası (önbelleğe yazılmaz)
 *
 * Yeni sürümde değişmesi gereken bir şey olursa PRECACHE_VERSION'ı artır.
 */

const PRECACHE_VERSION = 1;
const PRECACHE = `tg-precache-v${PRECACHE_VERSION}`;
const STATIC = "tg-static"; // adları hash'li olduğu için sürümsüz; eski önbellekteki sayfalar da çalışmaya devam eder
const ASSETS = "tg-assets";
const PAGES = "tg-pages";
const KNOWN = [PRECACHE, STATIC, ASSETS, PAGES];

const LOCALES = ["tr", "en"];
const DEFAULT_LOCALE = "tr";
const NETWORK_TIMEOUT_MS = 4000;
const LIMITS = { [STATIC]: 400, [ASSETS]: 400, [PAGES]: 60 };

const PRECACHE_URLS = [
  "/tr/offline",
  "/en/offline",
  "/tr/manifest.webmanifest",
  "/en/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
// Ana sayfalar ilk açılışta çevrimdışı da gelebilsin
const PRECACHE_PAGES = ["/tr", "/en"];

const CACHED_PAGE = /^\/(tr|en)(\/(city|place)\/.+)?\/?$/;
const ASSET_PREFIXES = ["/flags/", "/icons/", "/data/", "/textures/", "/_next/image"];

/**
 * İsteğin hangi stratejiyle karşılanacağı (saf fonksiyon; testler vm ile çağırır).
 * @param {{ url: string, origin: string, method: string, mode?: string, accept?: string, rsc?: boolean }} req
 * @returns {"bypass" | "static" | "asset" | "page-cache" | "page"}
 */
function classify(req) {
  if (req.method !== "GET") return "bypass";
  const url = new URL(req.url);
  if (url.origin !== req.origin) return "bypass";
  const path = url.pathname;
  if (path.startsWith("/api/")) return "bypass";
  if (req.rsc || url.searchParams.has("_rsc")) return "bypass";
  if (path.startsWith("/_next/static/")) return "static";
  if (ASSET_PREFIXES.some((p) => path.startsWith(p)) || path.endsWith(".webmanifest") || path === "/favicon.ico") {
    return "asset";
  }
  const isPage = req.mode === "navigate" || (req.accept || "").includes("text/html");
  if (!isPage) return "bypass";
  return CACHED_PAGE.test(path) ? "page-cache" : "page";
}

/** HTML içinde geçen hash'li Next dosyaları (script, stil, font, RSC verisindeki parça adları) */
function staticAssetsIn(html) {
  const out = new Set();
  // Tarayıcı bu adresleri HTML'de yazdığı gibi (ör. %5Blocale%5D) ister: önbellek anahtarı da aynı olmalı
  for (const m of html.matchAll(/(?:\/_next\/|["'])static\/(?:chunks|css|media)\/[A-Za-z0-9_\-./%@]+?\.(?:js|css|woff2?)/g)) {
    out.add("/_next/" + m[0].replace(/^(?:\/_next\/|["'])/, ""));
  }
  return [...out];
}

/** Yolun dili (çevrimdışı sayfasının hangi dilde gösterileceği) */
function localeOf(path) {
  const first = path.split("/")[1];
  return LOCALES.includes(first) ? first : DEFAULT_LOCALE;
}

if (typeof self !== "undefined" && typeof self.addEventListener === "function") {
  self.addEventListener("install", (event) => {
    event.waitUntil(
      (async () => {
        const pre = await caches.open(PRECACHE);
        await pre.addAll(PRECACHE_URLS);
        const pages = await caches.open(PAGES);
        await Promise.all(
          PRECACHE_PAGES.map((u) =>
            fetch(u, { credentials: "same-origin" })
              .then((res) => (res.ok ? pages.put(u, res) : undefined))
              .catch(() => undefined),
          ),
        );
        // Önceden alınan sayfaların JS/CSS dosyaları da gerekli: yoksa çevrimdışı açılınca sayfa yüklenemez
        const staticCache = await caches.open(STATIC);
        const assets = new Set();
        for (const u of [...PRECACHE_URLS.filter((x) => x.endsWith("/offline")), ...PRECACHE_PAGES]) {
          const res = await caches.match(u);
          if (res) for (const a of staticAssetsIn(await res.text())) assets.add(a);
        }
        await Promise.all(
          [...assets].map(async (a) => {
            if (await staticCache.match(a)) return;
            const res = await fetch(a).catch(() => undefined);
            if (res && res.ok) await staticCache.put(a, res);
          }),
        );
        await self.skipWaiting();
      })(),
    );
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        for (const name of await caches.keys()) {
          if (name.startsWith("tg-") && !KNOWN.includes(name)) await caches.delete(name);
        }
        await self.clients.claim();
      })(),
    );
  });

  self.addEventListener("fetch", (event) => {
    const req = event.request;
    const kind = classify({
      url: req.url,
      origin: self.location.origin,
      method: req.method,
      mode: req.mode,
      accept: req.headers.get("accept") || "",
      rsc: req.headers.get("rsc") === "1",
    });
    if (kind === "bypass") return;
    if (kind === "static") event.respondWith(cacheFirst(req, STATIC));
    else if (kind === "asset") event.respondWith(staleWhileRevalidate(event, req, ASSETS));
    else event.respondWith(page(event, req, kind === "page-cache"));
  });
}

async function trim(cacheName) {
  const limit = LIMITS[cacheName];
  if (!limit) return;
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i]);
}

async function put(cacheName, req, res) {
  const cache = await caches.open(cacheName);
  // En son kullanılan sona gelsin (trim en eskileri siler)
  await cache.delete(req);
  await cache.put(req, res);
  await trim(cacheName);
}

async function cacheFirst(req, cacheName) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await put(cacheName, req, res.clone());
  return res;
}

async function staleWhileRevalidate(event, req, cacheName) {
  const hit = await caches.match(req);
  const update = fetch(req)
    .then(async (res) => {
      if (res.ok) await put(cacheName, req, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return (await update) || Response.error();
}

async function offlinePage(path) {
  return (
    (await caches.match(`/${localeOf(path)}/offline`)) ||
    new Response("<h1>Offline</h1>", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })
  );
}

async function page(event, req, cacheable) {
  const path = new URL(req.url).pathname;
  const network = fetch(req).then(async (res) => {
    // Yalnızca başarılı ve yönlendirilmemiş yanıtlar (ör. giriş sayfasına yönlendirme saklanmasın)
    if (cacheable && res.ok && !res.redirected) await put(PAGES, req, res.clone());
    return res;
  });

  if (!cacheable) {
    try {
      return await network;
    } catch {
      return offlinePage(path);
    }
  }

  // Önce ağ; ağ yavaşsa (4 sn) önbellekteki sürüm, ağ yanıtı gelince arkada önbelleğe yazılır
  const timeout = new Promise((resolve) => setTimeout(() => resolve("timeout"), NETWORK_TIMEOUT_MS));
  event.waitUntil(network.catch(() => undefined));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== "timeout") return first;
    const cached = await matchPage(req);
    if (cached) return cached;
    return await network;
  } catch {
    return (await matchPage(req)) || offlinePage(path);
  }
}

async function matchPage(req) {
  return (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }));
}
