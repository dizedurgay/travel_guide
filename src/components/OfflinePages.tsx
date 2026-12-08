"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

type Saved = { url: string; title: string; kind: "city" | "place" };

const PAGE_CACHE = "tg-pages"; // public/sw.js ile aynı ad
const SAVED = /^\/(tr|en)\/(city|place)\//;

/** Service worker'ın kaydettiği şehir ve yer sayfaları (bu dilde), en son açılan önce */
async function savedPages(locale: string): Promise<Saved[]> {
  if (!("caches" in window) || !(await caches.has(PAGE_CACHE))) return [];
  const cache = await caches.open(PAGE_CACHE);
  const out: Saved[] = [];
  for (const req of [...(await cache.keys())].reverse()) {
    const url = new URL(req.url);
    const m = SAVED.exec(url.pathname);
    if (!m || m[1] !== locale) continue;
    const res = await cache.match(req);
    const html = res ? await res.text() : "";
    const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.split(" · ")[0]?.trim();
    out.push({ url: url.pathname + url.search, title: decode(title || url.pathname), kind: m[2] as Saved["kind"] });
  }
  return out;
}

function decode(s: string) {
  const el = document.createElement("textarea");
  el.innerHTML = s;
  return el.value;
}

export function OfflinePages({ locale }: { locale: string }) {
  const t = useTranslations("pwa");
  const [pages, setPages] = useState<Saved[] | null>(null);

  useEffect(() => {
    savedPages(locale)
      .then(setPages)
      .catch(() => setPages([]));
  }, [locale]);

  return (
    <div className="mt-2 flex w-full flex-col gap-6">
      <div className="flex justify-center gap-3">
        {/* Bağlantı geri geldiyse tam yükleme: service worker sayfayı ağdan getirir */}
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-lg bg-accent px-5 text-sm font-bold text-accent-ink"
        >
          {t("retry")}
        </button>
        <a href={`/${locale}`} className="grid min-h-11 place-items-center rounded-lg border border-line px-5 text-sm font-semibold">
          {t("goHome")}
        </a>
      </div>
      {pages && (
        <section className="text-left">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{t("savedPages")}</h2>
          {pages.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {pages.map((p) => (
                <li key={p.url}>
                  {/* Düz <a>: istemci geçişi (RSC) çevrimdışı çalışmaz, tam sayfa önbellekten gelir */}
                  <a href={p.url} className="flex min-h-12 items-center gap-3 px-4 py-3 text-sm hover:bg-panel-2">
                    <span aria-hidden>{p.kind === "city" ? "🏙️" : "📍"}</span>
                    <span className="min-w-0 truncate font-semibold">{p.title}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-line bg-panel p-4 text-sm text-muted">{t("noSavedPages")}</p>
          )}
        </section>
      )}
    </div>
  );
}
