"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { City } from "@/lib/types";
import type { SelectedCountry } from "./GlobeView";
import { Flag } from "./Flag";
import { CityMarkIcons } from "./CityMarkIcons";
import { TravelMarkButtons } from "./TravelMarkButtons";

type Props = {
  country: SelectedCountry;
  cities: City[];
  loading: boolean;
  locale: string;
  onClose: () => void;
};

export function CountryPanel({ country, cities, loading, locale, onClose }: Props) {
  const t = useTranslations("country");
  const fmt = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const name = locale === "tr" ? country.names.tr : country.names.en;

  return (
    <aside
      className="absolute inset-x-0 bottom-0 z-10 flex max-h-[55%] flex-col rounded-t-2xl border border-line bg-panel/95 shadow-2xl backdrop-blur
        md:inset-x-auto md:bottom-4 md:right-4 md:top-4 md:max-h-none md:w-80 md:rounded-2xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line p-4">
        <div>
          <Flag iso={country.iso} className="h-6 w-9" />
          <h2 className="mt-2 text-xl font-bold">{name}</h2>
          {country.iso && (
            <TravelMarkButtons
              kind="country"
              refId={country.iso}
              size="sm"
              className="mt-2"
              preview={{ country: country.iso, name: country.names.en, nameTr: country.names.tr }}
            />
          )}
          <p className="mt-2 text-xs text-muted">{t("pick")}</p>
        </div>
        <button
          onClick={onClose}
          aria-label={t("close")}
          className="rounded-md p-1.5 text-muted hover:bg-panel-2 hover:text-white"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div className="px-4 pt-3 text-[11px] font-bold uppercase tracking-wider text-muted">{t("cities")}</div>
      <ol className="scrollbar-thin flex-1 overflow-y-auto p-2">
        {loading &&
          Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="m-2 h-9 animate-pulse rounded-lg bg-panel-2" />
          ))}
        {!loading && !cities.length && <li className="p-3 text-sm text-muted">{t("noCities")}</li>}
        {cities.map((c, i) => (
          <li key={c.id} className="group flex items-center rounded-lg hover:bg-panel-2">
            <Link href={`/city/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2">
              <span className="w-5 text-right text-xs tabular-nums text-muted">{i + 1}</span>
              <span className="flex-1 truncate font-medium group-hover:text-accent">
                {c.names?.[locale as "tr" | "en"] ?? c.name}
              </span>
              <span className="text-xs tabular-nums text-muted">{fmt.format(c.population)}</span>
            </Link>
            <CityMarkIcons city={c} />
          </li>
        ))}
      </ol>
    </aside>
  );
}
