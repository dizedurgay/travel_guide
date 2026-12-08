import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getPlacesState, resolveCity } from "@/lib/places";
import { CATEGORIES, type Category, type City } from "@/lib/types";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Flag } from "@/components/Flag";
import { Footer } from "@/components/Footer";
import { LocalTime } from "@/components/LocalTime";
import { PlaceTable } from "@/components/PlaceTable";
import { PlacesLoader } from "@/components/PlacesLoader";
import { RefreshWhenReady } from "@/components/RefreshWhenReady";
import { TravelMarkButtons } from "@/components/TravelMarkButtons";
import { localName } from "@/lib/names";

type Params = { locale: string; cityId: string };
type Search = { cat?: string };

const lang = (l: string) => (l === "en" ? "en" : "tr");
const catOf = (c?: string): Category => (CATEGORIES.includes(c as Category) ? (c as Category) : "historic");

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, cityId } = await params;
  const city = await resolveCity(decodeURIComponent(cityId), lang(locale)).catch(() => null);
  if (!city) return {};
  const t = await getTranslations({ locale, namespace: "city" });
  return { title: t("topIn", { city: localName(city, locale) }) };
}

export default async function CityPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { locale, cityId } = await params;
  const { cat } = await searchParams;
  setRequestLocale(locale);
  const category = catOf(cat);
  const t = await getTranslations("city");
  const tc = await getTranslations("categories");

  const city = await resolveCity(decodeURIComponent(cityId), lang(locale)).catch(() => null);
  if (!city) notFound();

  const region = city.country ? new Intl.DisplayNames([locale], { type: "region" }).of(city.country) : null;
  const pop = city.population ? new Intl.NumberFormat(locale).format(city.population) : null;

  return (
    <>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <div className="mb-6">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
            <Flag iso={city.country} />
            {region}
            {pop && <> · {pop}</>}
            {" · "}
            <LocalTime timezone={city.timezone} />
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t("topIn", { city: localName(city, locale) })}
          </h1>
          <TravelMarkButtons
            kind="city"
            refId={city.id}
            className="mt-3"
            preview={{ country: city.country, name: city.name, nameTr: city.names?.tr, lat: city.lat, lng: city.lng }}
          />
        </div>

        <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
          {CATEGORIES.map((c) => (
            <Link
              key={c}
              href={{ pathname: `/city/${city.id}`, query: { cat: c } }}
              scroll={false}
              aria-current={c === category ? "page" : undefined}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-3 text-sm font-semibold transition md:py-2.5 ${
                c === category ? "bg-accent text-accent-ink" : "text-muted hover:bg-panel-2 hover:text-white"
              }`}
            >
              <CategoryIcon category={c} className="h-4 w-4" />
              {tc(c)}
            </Link>
          ))}
        </nav>

        <Suspense key={category} fallback={<ListSkeleton message={t("loading")} />}>
          <PlaceList city={city} category={category} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

/** Önbellekte veri varsa anında liste; yoksa arka planda toplanırken PlacesLoader yoklama yapar */
async function PlaceList({ city, category }: { city: City; category: Category }) {
  const t = await getTranslations("city");
  const state = await getPlacesState(city, category).catch((err) => {
    console.error("[city]", err);
    return { status: "error" as const, error: String(err) };
  });
  if (state.status === "ready") {
    const locale = await getLocale();
    return (
      <>
        {state.stale && <p className="mb-3 text-xs text-muted">{t("staleNote")}</p>}
        {state.wikiPending && (
          <p className="mb-3 flex items-center gap-2 text-xs text-muted">
            <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            {t("wikiPending")}
            <RefreshWhenReady />
          </p>
        )}
        <PlaceTable places={state.places} city={city} category={category} />
        {state.osmDate && (
          <p className="mt-3 text-xs text-muted">
            {t("osmDate", {
              date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
                new Date(`${state.osmDate}T00:00:00Z`),
              ),
            })}
          </p>
        )}
      </>
    );
  }
  return <PlacesLoader city={city} category={category} initial={state} />;
}

function ListSkeleton({ message }: { message: string }) {
  return (
    <div>
      <p className="mb-4 flex items-center gap-2 text-sm text-muted">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        {message}
      </p>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 p-4">
            <div className="h-6 w-8 animate-pulse rounded bg-panel-2" />
            <div className="h-20 w-14 animate-pulse rounded-md bg-panel-2" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 animate-pulse rounded bg-panel-2" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-panel-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
