import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

type Req = { url: string; origin: string; method: string; mode?: string; accept?: string; rsc?: boolean };
type Kind = "bypass" | "static" | "asset" | "page-cache" | "page";

// public/sw.js tarayıcı dosyası: içindeki saf classify() fonksiyonunu vm ile yükle (self yokken olay dinleyicileri kurulmaz)
const source = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
const ctx = vm.createContext({ URL });
vm.runInContext(source, ctx);
const classify = ctx.classify as (r: Req) => Kind;
const localeOf = ctx.localeOf as (p: string) => string;

const ORIGIN = "https://travel.example";
const nav = (p: string): Req => ({ url: ORIGIN + p, origin: ORIGIN, method: "GET", mode: "navigate", accept: "text/html" });
const get = (p: string, extra: Partial<Req> = {}): Req => ({ url: ORIGIN + p, origin: ORIGIN, method: "GET", mode: "cors", ...extra });

describe("service worker önbellek kuralları", () => {
  it("API istekleri hiçbir koşulda önbelleğe gitmez (giriş, oy, plan, arama, yer listesi)", () => {
    for (const p of ["/api/auth/me", "/api/auth/login", "/api/ratings", "/api/trips", "/api/trips/1/items", "/api/places?cityId=1&category=cafe", "/api/search?q=ist"]) {
      expect(classify(get(p))).toBe("bypass");
      expect(classify(nav(p))).toBe("bypass");
    }
  });

  it("GET dışındaki istekler dokunulmadan ağa gider", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(classify({ ...nav("/tr/city/745044"), method })).toBe("bypass");
      expect(classify({ ...get("/api/ratings"), method })).toBe("bypass");
    }
  });

  it("Next istemci geçişleri (RSC) ve başka sitelere giden istekler dokunulmaz", () => {
    expect(classify(get("/tr/city/745044", { rsc: true }))).toBe("bypass");
    expect(classify(get("/tr/city/745044?_rsc=abc12"))).toBe("bypass");
    expect(classify({ ...get("/wiki/x.jpg"), url: "https://upload.wikimedia.org/wiki/x.jpg" })).toBe("bypass");
  });

  it("hash'li Next dosyaları önce önbellekten, diğer statik dosyalar arkada tazelenerek", () => {
    expect(classify(get("/_next/static/chunks/app-123.js"))).toBe("static");
    expect(classify(get("/_next/static/css/abc.css"))).toBe("static");
    for (const p of ["/flags/TR.svg", "/icons/icon-192.png", "/data/countries.geojson", "/textures/night-sky.png", "/tr/manifest.webmanifest", "/favicon.ico"]) {
      expect(classify(get(p))).toBe("asset");
    }
  });

  it("ana sayfa, şehir ve yer sayfaları çevrimdışı için saklanır", () => {
    for (const p of ["/tr", "/en/", "/tr/city/745044", "/tr/city/745044?cat=cafe", "/en/place/node/123?city=745044", "/tr/city/osm-r-11562233"]) {
      expect(classify(nav(p))).toBe("page-cache");
    }
  });

  it("kişiye özel ya da diğer sayfalar saklanmaz (ağdan, olmazsa çevrimdışı sayfası)", () => {
    for (const p of ["/tr/account", "/tr/plans", "/tr/plans/5", "/tr/login", "/en/register", "/", "/tr/offline"]) {
      expect(classify(nav(p))).toBe("page");
    }
  });

  it("önceden alınan sayfanın JS/CSS dosyaları HTML'deki yazılışıyla bulunur", () => {
    const staticAssetsIn = ctx.staticAssetsIn as (html: string) => string[];
    const html =
      '<link rel="stylesheet" href="/_next/static/css/7b1a.css"/>' +
      '<script src="/_next/static/chunks/app/%5Blocale%5D/offline/page-1f2e.js" async></script>' +
      '<script>self.__next_f.push([1,"3:I[\\"static/chunks/5321-aa.js\\",\\"static/chunks/5321-aa.js\\"]"])</script>' +
      '<link rel="preload" href="/_next/static/media/inter.p.woff2" as="font"/>';
    expect([...staticAssetsIn(html)].sort()).toEqual([
      "/_next/static/chunks/5321-aa.js",
      "/_next/static/chunks/app/%5Blocale%5D/offline/page-1f2e.js",
      "/_next/static/css/7b1a.css",
      "/_next/static/media/inter.p.woff2",
    ]);
  });

  it("çevrimdışı sayfasının dili yoldan gelir", () => {
    expect(localeOf("/en/city/1")).toBe("en");
    expect(localeOf("/tr/plans")).toBe("tr");
    expect(localeOf("/")).toBe("tr");
  });
});
