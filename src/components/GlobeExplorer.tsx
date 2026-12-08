"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import type { CountryListItem } from "@/lib/country-search";
import { countryStatuses, type MarkStatus } from "@/lib/travel-map";
import type { City } from "@/lib/types";
import type { CountryFeature, SelectedCountry } from "./GlobeView";
import { CountryPanel } from "./CountryPanel";
import { MapLegend } from "./MapLegend";
import { MobileExplorer } from "./MobileExplorer";
import { useSession } from "./SessionProvider";

function GlobeLoading() {
  const t = useTranslations("globe");
  return (
    <div className="absolute inset-0 grid place-items-center text-sm text-muted">
      <div className="flex flex-col items-center gap-4">
        <div className="h-40 w-40 animate-pulse rounded-full bg-gradient-to-br from-sky-900/60 to-panel" />
        {t("loading")}
      </div>
    </div>
  );
}

// three.js tarayıcı gerektirir: sunucuda render edilmez
const GlobeView = dynamic(() => import("./GlobeView"), { ssr: false, loading: () => <GlobeLoading /> });

type CountryInfo = { iso: string; names: { tr: string; en: string }; lat: number; lng: number };

const fromFeature = (f: CountryFeature): SelectedCountry => ({
  iso: f.properties.iso,
  names: { tr: f.properties.tr, en: f.properties.en },
  lat: f.properties.lat,
  lng: f.properties.lng,
  feature: f,
});

const PHONE_QUERY = "(max-width: 767px)";
/** Telefonda kullanıcı 3D dünyayı seçtiyse "globe" */
const VIEW_PREF_KEY = "tg_view";

/**
 * "globe": 3D dünya; "list": telefonda hafif görünüm (three.js indirilmez);
 * "pending": ekran boyutu henüz bilinmiyor (sunucu çıktısı ve ilk kare; hidrasyon uyuşmazlığı olmasın)
 */
type ViewMode = "pending" | "globe" | "list";

function useViewMode() {
  const [mode, setMode] = useState<ViewMode>("pending");
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const decide = () => {
      setIsPhone(mq.matches);
      const pref = safeStorage(() => localStorage.getItem(VIEW_PREF_KEY));
      setMode(mq.matches && pref !== "globe" ? "list" : "globe");
    };
    decide();
    mq.addEventListener("change", decide);
    return () => mq.removeEventListener("change", decide);
  }, []);
  const choose = useCallback((next: "globe" | "list") => {
    safeStorage(() => (next === "globe" ? localStorage.setItem(VIEW_PREF_KEY, "globe") : localStorage.removeItem(VIEW_PREF_KEY)));
    setMode(next);
  }, []);
  return { mode, isPhone, choose };
}

/** Gizli sekme ya da kapalı depolama hata fırlatmasın */
function safeStorage<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

/** Seçili ülkeyi URL'ye yazar (?country=TR): paylaşılabilir bağlantı, geri tuşu ve aramadan gelme */
function writeCountryParam(iso: string | null) {
  const url = new URL(window.location.href);
  if (iso) url.searchParams.set("country", iso);
  else url.searchParams.delete("country");
  window.history.replaceState(null, "", url);
}

/**
 * ?country= parametresini okur. useSearchParams statik sayfada kendi Suspense sınırına kadar her şeyi
 * istemciye bırakır; ayrı bir bileşende tutulunca GlobeExplorer (ve telefondaki ülke listesi) HTML'de gelir.
 */
function CountryParam({ onChange }: { onChange: (iso: string | null) => void }) {
  const iso = useSearchParams().get("country")?.toUpperCase() ?? null;
  useEffect(() => onChange(iso), [iso, onChange]);
  return null;
}

export function GlobeExplorer({ countryList }: { countryList: CountryListItem[] }) {
  const t = useTranslations("globe");
  const tMobile = useTranslations("mobile");
  const locale = useLocale();
  const router = useRouter();
  const [paramIso, setParamIso] = useState<string | null>(null);
  const [countries, setCountries] = useState<CountryFeature[]>([]);
  const [selected, setSelected] = useState<SelectedCountry | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const { mode, isPhone, choose } = useViewMode();
  const { marks } = useSession();
  const countryStatus = useMemo(() => countryStatuses(marks), [marks]);
  const cityStatus = useMemo(
    () => new Map<string, MarkStatus>(marks.filter((m) => m.kind === "city").map((m) => [m.ref, m.status])),
    [marks],
  );

  // Ülke poligonları (200 KB) yalnızca 3D dünya için gerekli
  useEffect(() => {
    if (mode !== "globe" || countries.length) return;
    fetch("/data/countries.geojson")
      .then((r) => r.json())
      .then((g: { features: CountryFeature[] }) => setCountries(g.features))
      .catch(() => {});
  }, [mode, countries.length]);

  // URL'deki ülke (aramadan ya da paylaşılan bağlantıdan) → seçim
  useEffect(() => {
    if (mode === "pending") return;
    if (!paramIso || !/^[A-Z]{2}$/.test(paramIso)) {
      if (!paramIso) setSelected((s) => (s?.iso ? null : s));
      return;
    }
    if (selected?.iso === paramIso) return;
    const feature = countries.find((f) => f.properties.iso === paramIso);
    if (feature) setSelected(fromFeature(feature));
    else if (mode === "list" || countries.length) {
      // Poligon yok (küçük ülke ya da hafif görünüm): ad ve merkez /api/cities yanıtından gelir
      setSelected({ iso: paramIso, names: { tr: paramIso, en: paramIso }, lat: NaN, lng: NaN });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramIso, countries, mode]);

  // Seçili ülkenin şehirleri (+ poligonsuz ülkeler için ad/merkez)
  const selectedIso = selected?.iso ?? null;
  useEffect(() => {
    setCities([]);
    if (!selectedIso) return;
    const ctrl = new AbortController();
    setLoadingCities(true);
    fetch(`/api/cities?country=${selectedIso}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d: { cities: City[]; country: CountryInfo | null }) => {
        setCities(d.cities);
        const info = d.country;
        if (info) {
          setSelected((s) =>
            s && s.iso === info.iso && !s.feature ? { ...s, names: info.names, lat: info.lat, lng: info.lng } : s,
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCities(false));
    return () => ctrl.abort();
  }, [selectedIso]);

  const selectFeature = useCallback((f: CountryFeature) => {
    setSelected(fromFeature(f));
    writeCountryParam(f.properties.iso);
  }, []);

  // Hafif görünümde listeden seçim: ad listeden, merkez ve diğer dildeki ad /api/cities yanıtından gelir
  const selectListed = useCallback((c: CountryListItem) => {
    setSelected({ iso: c.iso, names: { tr: c.name, en: c.name }, lat: NaN, lng: NaN });
    writeCountryParam(c.iso);
  }, []);

  const close = useCallback(() => {
    setSelected(null);
    writeCountryParam(null);
  }, []);

  const openCity = useCallback((c: City) => router.push(`/city/${c.id}`), [router]);
  const globeCities = useMemo(() => cities.slice(0, 15), [cities]);
  // Merkez henüz bilinmiyorsa (poligonsuz ülke, yanıt bekleniyor) kameraya gönderme
  const globeSelected = selected && Number.isFinite(selected.lat) ? selected : null;

  const param = (
    <Suspense fallback={null}>
      <CountryParam onChange={setParamIso} />
    </Suspense>
  );

  // Ekran boyutu bilinmeden (sunucu çıktısı, ilk kare) liste telefonda hemen görünür, masaüstünde gizli kalır.
  // "pending" ve "list" aynı ağacı kullanır: geçişte liste yeniden çizilmez.
  if (mode !== "globe") {
    return (
      <div className={`relative flex-1 overflow-hidden ${mode === "pending" ? "md:hidden" : ""}`}>
        {param}
        <MobileExplorer
          countries={countryList}
          countryStatus={countryStatus}
          onSelect={selectListed}
          onShowGlobe={() => choose("globe")}
        />
        {selected && (
          <CountryPanel country={selected} cities={cities} loading={loadingCities} locale={locale} onClose={close} />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex-1 overflow-hidden">
      {param}
      {isPhone && (
        <button
          type="button"
          onClick={() => choose("list")}
          className="absolute right-4 top-4 z-10 min-h-11 rounded-full border border-line bg-ink/80 px-4 text-sm font-semibold backdrop-blur"
        >
          {tMobile("showList")}
        </button>
      )}
      <GlobeView
        countries={countries}
        selected={globeSelected}
        cities={globeCities}
        locale={locale}
        onSelect={selectFeature}
        onCity={openCity}
        countryStatus={countryStatus}
        cityStatus={cityStatus}
      />
      <MapLegend className="absolute left-4 top-4 z-10" />
      {!selected && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center px-4">
          <div className="rounded-full border border-line bg-ink/80 px-4 py-2 text-sm text-muted backdrop-blur">
            {t("hint")}
          </div>
        </div>
      )}
      {selected && (
        <CountryPanel country={selected} cities={cities} loading={loadingCities} locale={locale} onClose={close} />
      )}
    </div>
  );
}
