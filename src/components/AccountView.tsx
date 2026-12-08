"use client";

import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  countryStatuses,
  groupByCountry,
  travelStats,
  type MarkStatus,
  type TravelMark,
} from "@/lib/travel-map";
import { Flag } from "./Flag";
import type { CountryFeature } from "./GlobeView";
import { useSession } from "./SessionProvider";

const GlobeView = dynamic(() => import("./GlobeView"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse rounded-full bg-panel-2" />,
});

const noop = () => {};

/** Hesap sayfası: istatistikler, dünya önizlemesi ve "Gittiklerim / Gitmek istediklerim" listeleri */
export function AccountView() {
  const t = useTranslations("account");
  const tm = useTranslations("marks");
  const locale = useLocale();
  const { marks, mark } = useSession();
  const [tab, setTab] = useState<MarkStatus>("visited");
  const [countries, setCountries] = useState<CountryFeature[]>([]);
  const stats = useMemo(() => travelStats(marks), [marks]);
  const statuses = useMemo(() => countryStatuses(marks), [marks]);
  const regionName = useMemo(() => new Intl.DisplayNames([locale], { type: "region" }), [locale]);
  const withPolygon = useMemo(() => new Set(countries.map((c) => c.properties.iso)), [countries]);

  useEffect(() => {
    fetch("/data/countries.geojson")
      .then((r) => r.json())
      .then((g: { features: CountryFeature[] }) => setCountries(g.features))
      .catch(() => {});
  }, []);

  const groups = useMemo(
    () =>
      groupByCountry(marks.filter((m) => m.status === tab))
        .map((g) => ({ ...g, label: regionName.of(g.country) ?? g.country }))
        .sort((a, b) => a.label.localeCompare(b.label, locale)),
    [marks, tab, regionName, locale],
  );

  const name = (m: TravelMark) => (locale === "tr" ? (m.nameTr ?? m.name) : m.name);
  const other: MarkStatus = tab === "visited" ? "wish" : "visited";

  const cards = [
    { label: t("visitedCountries"), value: stats.visitedCountries, color: "text-visited" },
    { label: t("visitedCities"), value: stats.visitedCities, color: "text-visited" },
    { label: t("wishCountries"), value: stats.wishCountries, color: "text-wish" },
    { label: t("wishCities"), value: stats.wishCities, color: "text-wish" },
  ];

  return (
    <div className="mt-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {cards.map((c) => (
              <div key={c.label} className="rounded-2xl border border-line bg-panel p-4">
                <div className={`text-3xl font-extrabold tabular-nums ${c.color}`}>{c.value}</div>
                <div className="mt-1 text-xs text-muted">{c.label}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{t("world", { percent: stats.worldPercent })}</p>

          <div role="tablist" className="mt-6 flex gap-1 rounded-xl border border-line bg-panel p-1">
            {(["visited", "wish"] as const).map((s) => (
              <button
                key={s}
                role="tab"
                type="button"
                aria-selected={tab === s}
                onClick={() => setTab(s)}
                className={`flex-1 rounded-lg px-4 py-3 text-sm font-semibold transition md:py-2 ${
                  tab === s ? (s === "visited" ? "bg-visited text-black" : "bg-wish text-black") : "text-muted hover:text-white"
                }`}
              >
                {s === "visited" ? t("tabVisited") : t("tabWish")}
              </button>
            ))}
          </div>

          {!groups.length ? (
            <p className="mt-6 rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
              {tab === "visited" ? t("emptyVisited") : t("emptyWish")}
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {groups.map((g) => (
                <li key={g.country} className="rounded-2xl border border-line bg-panel p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <Flag iso={g.country} className="h-5 w-7" />
                    <Link href={`/?country=${g.country}`} className="-my-2 inline-block py-2 text-lg font-bold hover:text-accent md:my-0 md:py-0">
                      {g.label}
                    </Link>
                    {g.cities.length > 0 && <span className="text-xs text-muted">{t("cityCount", { count: g.cities.length })}</span>}
                    {countries.length > 0 && !withPolygon.has(g.country) && (
                      <span className="text-[11px] text-muted" title={t("smallCountry")}>
                        ◦ {t("smallCountry")}
                      </span>
                    )}
                    {g.self && (
                      <MarkActions
                        onMove={() => mark("country", g.country, other)}
                        onRemove={() => mark("country", g.country, null)}
                        moveLabel={other === "visited" ? t("toVisited") : t("toWish")}
                        removeLabel={tm("remove")}
                        className="ml-auto"
                      />
                    )}
                  </div>
                  {g.self && <p className="mt-1 text-xs text-muted">{t("wholeCountry")}</p>}
                  {g.cities.length > 0 && (
                    <ul className="mt-3 divide-y divide-line border-t border-line">
                      {g.cities.map((c) => (
                        <li key={c.ref} className="flex flex-wrap items-center gap-2 py-2">
                          <Link href={`/city/${c.ref}`} className="-my-2.5 min-w-0 flex-1 truncate py-2.5 font-medium hover:text-accent md:my-0 md:py-0">
                            {name(c)}
                          </Link>
                          <MarkActions
                            onMove={() => mark("city", c.ref, other)}
                            onRemove={() => mark("city", c.ref, null)}
                            moveLabel={other === "visited" ? t("toVisited") : t("toWish")}
                            removeLabel={tm("remove")}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="flex flex-col gap-3">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-line bg-ink">
            <GlobeView
              countries={countries}
              selected={null}
              cities={[]}
              locale={locale}
              onSelect={noop}
              onCity={noop}
              countryStatus={statuses}
              readOnly
              initialAltitude={2.6}
            />
          </div>
          <div className="flex justify-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-visited" aria-hidden />
              {tm("visited")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-wish" aria-hidden />
              {tm("wish")}
            </span>
          </div>
          <Link href="/plans" className="py-3 text-center text-sm font-semibold text-accent hover:underline md:mt-2 md:py-0">
            {t("plansLink")} →
          </Link>
        </aside>
      </div>
    </div>
  );
}

function MarkActions({
  onMove,
  onRemove,
  moveLabel,
  removeLabel,
  className = "",
}: {
  onMove: () => void;
  onRemove: () => void;
  moveLabel: string;
  removeLabel: string;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 text-xs ${className}`}>
      <button type="button" onClick={onMove} className="min-h-11 rounded-full border border-line px-2.5 py-1 text-muted hover:text-white md:min-h-0">
        {moveLabel}
      </button>
      <button type="button" onClick={onRemove} className="min-h-11 rounded-full px-2 py-1 text-muted hover:text-closed md:min-h-0">
        {removeLabel}
      </button>
    </div>
  );
}
