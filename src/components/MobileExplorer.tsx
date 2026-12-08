"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { filterCountryList, type CountryListItem } from "@/lib/country-search";
import type { MarkStatus } from "@/lib/travel-map";
import { Flag } from "./Flag";
import { MapLegend } from "./MapLegend";

type Props = {
  /** Sayfayla birlikte sunucuda hazırlanır: liste ilk karede görünür, çevrimdışı da açılır */
  countries: CountryListItem[];
  countryStatus: Map<string, MarkStatus>;
  onSelect: (country: CountryListItem) => void;
  onShowGlobe: () => void;
};

/** Telefonda 3D dünya yerine: süzülebilir ülke listesi (three.js ve dokular hiç indirilmez) */
export function MobileExplorer({ countries, countryStatus, onSelect, onShowGlobe }: Props) {
  const t = useTranslations("mobile");
  const [q, setQ] = useState("");
  const shown = useMemo(() => filterCountryList(countries, q), [countries, q]);

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 pb-10 pt-5">
        <p className="text-sm text-muted">{t("intro")}</p>
        <MapLegend />
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h1 className="text-xs font-bold uppercase tracking-wider text-muted">{t("countries")}</h1>
            <span className="text-xs tabular-nums text-muted">{shown.length}</span>
          </div>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("filter")}
            aria-label={t("filter")}
            className="mb-3 h-12 w-full rounded-xl border border-line bg-panel px-4 text-base outline-none placeholder:text-muted focus:border-accent"
          />
          {!shown.length && <p className="p-4 text-sm text-muted">{t("noMatch")}</p>}
          {shown.length > 0 && (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
              {shown.map((c) => {
                const status = countryStatus.get(c.iso);
                return (
                  // Ekran dışındaki satırların stil ve çizim işi ertelenir
                  <li key={c.iso} className="[contain-intrinsic-size:auto_48px] [content-visibility:auto]">
                    <button
                      type="button"
                      onClick={() => onSelect(c)}
                      className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-panel-2"
                    >
                      <Flag iso={c.iso} className="h-5 w-7 shrink-0" />
                      <span className="flex-1 truncate font-medium">{c.name}</span>
                      {status && (
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${status === "visited" ? "bg-visited" : "bg-wish"}`}
                          aria-hidden
                        />
                      )}
                      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <button
          type="button"
          onClick={onShowGlobe}
          className="mx-auto min-h-11 rounded-full border border-line px-5 text-sm font-semibold text-muted active:bg-panel-2"
        >
          {t("show3d")}
        </button>
      </div>
    </div>
  );
}
