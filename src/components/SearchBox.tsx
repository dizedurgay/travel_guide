"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import type { CountrySearchResult } from "@/lib/country-search";
import type { CitySearchResult } from "@/lib/types";
import { localName } from "@/lib/names";
import { Flag } from "./Flag";

type Item = { kind: "country"; data: CountrySearchResult } | { kind: "city"; data: CitySearchResult };

export function SearchBox() {
  const t = useTranslations("search");
  const locale = useLocale();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [countries, setCountries] = useState<CountrySearchResult[]>([]);
  const [local, setLocal] = useState<CitySearchResult[]>([]);
  const [remote, setRemote] = useState<CitySearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const regions = useMemo(() => new Intl.DisplayNames([locale], { type: "region" }), [locale]);
  const fmt = useMemo(() => new Intl.NumberFormat(locale, { notation: "compact" }), [locale]);

  // Yerel listede otomatik tamamlama: ülkeler + GeoNames şehirleri
  useEffect(() => {
    setRemote(null);
    setActive(0);
    const query = q.trim();
    if (query.length < 2) {
      setLocal([]);
      setCountries([]);
      return;
    }
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&lang=${locale}`, {
          signal: ctrl.signal,
        });
        const data = (await res.json()) as { countries: CountrySearchResult[]; results: CitySearchResult[] };
        setCountries(data.countries);
        setLocal(data.results);
        // Yerelde hiçbir şey yoksa otomatik olarak OSM'de (küçük yerleşimler) ara
        if (!data.results.length && !data.countries.length) void searchRemote(query, ctrl.signal);
      } catch {
        /* iptal edildi */
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, locale]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  async function searchRemote(query: string, signal?: AbortSignal) {
    setLoading(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}&lang=${locale}`, { signal });
      const data = (await res.json()) as { results: CitySearchResult[] };
      const known = new Set(local.map((r) => `${r.name}|${r.country}`));
      setRemote(data.results.filter((r) => !known.has(`${r.name}|${r.country}`)));
    } catch {
      setRemote([]);
    } finally {
      setLoading(false);
    }
  }

  const items: Item[] = [
    ...countries.map((data) => ({ kind: "country" as const, data })),
    ...[...local, ...(remote ?? [])].map((data) => ({ kind: "city" as const, data })),
  ];

  function go(item: Item) {
    setOpen(false);
    setQ("");
    if (item.kind === "country") router.push(`/?country=${item.data.iso}`);
    else router.push(`/city/${item.data.id}`);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (items[active]) go(items[active]);
      else if (q.trim().length >= 2 && remote === null) void searchRemote(q.trim());
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showPanel = open && q.trim().length >= 2;
  const firstCity = items.findIndex((i) => i.kind === "city");

  return (
    <div ref={boxRef} className="relative mx-auto w-full max-w-xl">
      <svg
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKey}
        placeholder={t("placeholder")}
        aria-label={t("placeholder")}
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="city-search-results"
        className="h-11 w-full rounded-lg border border-line bg-panel pl-9 pr-3 text-base outline-none md:h-10 md:text-sm transition placeholder:text-muted focus:border-accent"
      />
      {showPanel && (
        <div
          id="city-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-12 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-panel shadow-2xl"
        >
          {items.map((item, i) => (
            <div key={item.kind === "country" ? `c-${item.data.iso}` : item.data.id}>
              {i === 0 && item.kind === "country" && <SectionTitle>{t("countries")}</SectionTitle>}
              {i === firstCity && <SectionTitle>{t("cities")}</SectionTitle>}
              <button
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(item)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm ${
                  i === active ? "bg-panel-2" : ""
                }`}
              >
                {item.kind === "country" ? (
                  <>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Flag iso={item.data.iso} className="h-5 w-7" />
                      <span className="font-semibold">{item.data.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{t("country")}</span>
                  </>
                ) : (
                  <>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Flag iso={item.data.country} />
                      <span className="font-semibold">{localName(item.data, locale)}</span>
                      <span className="truncate text-muted">
                        {item.data.detail || (item.data.country ? regions.of(item.data.country) : "")}
                      </span>
                    </span>
                    {item.data.population ? (
                      <span className="shrink-0 text-xs text-muted">
                        {t("population", { count: fmt.format(item.data.population) })}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-muted">{t("osmBadge")}</span>
                    )}
                  </>
                )}
              </button>
            </div>
          ))}
          {loading && <div className="px-4 py-2.5 text-sm text-muted">{t("searching")}</div>}
          {!loading && !items.length && remote !== null && (
            <div className="px-4 py-2.5 text-sm text-muted">{t("noResults")}</div>
          )}
          {!loading && remote === null && items.length > 0 && (
            <button
              onClick={() => searchRemote(q.trim())}
              className="w-full border-t border-line px-4 py-2.5 text-left text-xs font-semibold text-accent hover:bg-panel-2"
            >
              {t("moreFromOsm")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-t border-line px-4 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-wider text-muted first:border-t-0">
      {children}
    </div>
  );
}
