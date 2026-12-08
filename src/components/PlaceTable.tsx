"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { evaluateHours } from "@/lib/hours";
import { imageCors } from "@/lib/images";
import type { Category, City, RankedPlace } from "@/lib/types";
import { CategoryIcon } from "./CategoryIcon";
import { HoursBadge } from "./Hours";
import { ScoreBadge } from "./ScoreBadge";
import { useCuisineLabel, useKindLabel } from "./useKindLabel";

type SortKey = "combined" | "user" | "wiki" | "name";
const PAGE = 30;

export function PlaceTable({ places, city, category }: { places: RankedPlace[]; city: City; category: Category }) {
  const t = useTranslations("city");
  const tt = useTranslations("table");
  const ts = useTranslations("score");
  const locale = useLocale() as "tr" | "en";
  const kindLabel = useKindLabel();
  const cuisineLabel = useCuisineLabel();
  const [sort, setSort] = useState<SortKey>("combined");
  const [openOnly, setOpenOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [now, setNow] = useState<number | null>(null);
  const hasHours = places.some((p) => p.openingHours);
  const ctx = { lat: city.lat, lng: city.lng, country: city.country, timezone: city.timezone };

  useEffect(() => setNow(Date.now()), []);

  const openIds = useMemo(() => {
    if (!openOnly || now == null) return null;
    const set = new Set<string>();
    for (const p of places) {
      const h = evaluateHours(p.openingHours, { ...ctx, lat: p.lat, lng: p.lng }, new Date(now));
      if (h.status === "ok" && h.open) set.add(p.id);
    }
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOnly, now, places]);

  const rows = useMemo(() => {
    const collator = new Intl.Collator(locale);
    const list = openIds ? places.filter((p) => openIds.has(p.id)) : [...places];
    const num = (v: number | null) => (v == null ? -1 : v);
    switch (sort) {
      case "user":
        list.sort((a, b) => num(b.user.avg) - num(a.user.avg) || b.user.count - a.user.count);
        break;
      case "wiki":
        list.sort((a, b) => num(b.wikiScore) - num(a.wikiScore));
        break;
      case "name":
        list.sort((a, b) => collator.compare(a.names[locale] ?? a.name, b.names[locale] ?? b.name));
        break;
    }
    return list;
  }, [places, sort, openIds, locale]);

  if (!places.length) {
    return <p className="rounded-2xl border border-line bg-panel p-8 text-center text-muted">{t("empty")}</p>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-muted">{t("places", { count: rows.length })}</span>
        <div className="flex flex-wrap items-center gap-4">
          {hasHours && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-0">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="h-5 w-5 accent-[#f5c518] md:h-4 md:w-4"
              />
              {t("openOnly")}
            </label>
          )}
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">{t("sortBy")}</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="min-h-11 rounded-lg border border-line bg-panel px-2 py-1.5 text-base outline-none focus:border-accent md:min-h-0 md:text-sm"
            >
              {(["combined", "user", "wiki", "name"] as const).map((k) => (
                <option key={k} value={k}>
                  {t(`sort.${k}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
        {rows.slice(0, limit).map((p, i) => {
          const name = p.names[locale] ?? p.name;
          return (
            <li key={p.id}>
              <Link
                href={`/place/${p.osmType}/${p.osmId}?city=${encodeURIComponent(city.id)}`}
                className="group flex items-center gap-3 p-3 transition hover:bg-panel-2 sm:gap-4 sm:p-4"
              >
                <span className="w-7 shrink-0 text-right text-lg font-bold tabular-nums text-muted sm:w-9 sm:text-xl">
                  {i + 1}
                </span>
                <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-md bg-panel-2 sm:h-20 sm:w-14">
                  {p.thumb ? (
                    // Wikipedia küçük resimleri farklı alan adlarından gelebildiği için düz <img>
                    <img src={p.thumb} alt="" loading="lazy" crossOrigin={imageCors(p.thumb)} className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-muted">
                      <CategoryIcon category={category} className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold group-hover:text-accent">{name}</h2>
                  <p className="truncate text-xs text-muted">
                    {kindLabel(p.kind, p.category)}
                    {cuisineLabel(p.cuisine) && ` · ${cuisineLabel(p.cuisine)}`}
                    {p.address && ` · ${p.address}`}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <ScoreBadge size="sm" variant="combined" label={ts("combined")} help={ts("combinedHelp")} value={p.combined} />
                    <ScoreBadge size="sm" variant="wiki" label={ts("wiki")} help={ts("wikiHelp")} value={p.wikiScore} />
                    <span className="inline-flex items-center gap-1">
                      <ScoreBadge size="sm" variant="user" label={ts("user")} help={ts("userHelp")} value={p.user.avg} />
                      <span className="text-xs text-muted">({tt("votes", { count: p.user.count })})</span>
                    </span>
                  </div>
                  {(p.openingHours || category !== "historic") && (
                    <div className="mt-1.5 sm:hidden">
                      <HoursBadge raw={p.openingHours} ctx={{ ...ctx, lat: p.lat, lng: p.lng }} />
                    </div>
                  )}
                </div>
                {(p.openingHours || category !== "historic") && (
                  <div className="hidden w-36 shrink-0 sm:block">
                    <HoursBadge raw={p.openingHours} ctx={{ ...ctx, lat: p.lat, lng: p.lng }} />
                  </div>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
      {rows.length > limit && (
        <button
          onClick={() => setLimit((l) => l + PAGE)}
          className="mt-4 w-full rounded-xl border border-line py-3 text-sm font-semibold hover:border-accent hover:text-accent"
        >
          + {Math.min(PAGE, rows.length - limit)}
        </button>
      )}
    </div>
  );
}
