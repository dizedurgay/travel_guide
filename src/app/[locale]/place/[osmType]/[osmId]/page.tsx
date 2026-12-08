import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getPlaceDetail } from "@/lib/place-detail";
import { resolveCity } from "@/lib/places";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Footer } from "@/components/Footer";
import { OpeningHours } from "@/components/Hours";
import { MiniMapLazy } from "@/components/MiniMapLazy";
import { RatingWidget } from "@/components/RatingWidget";
import { ScoreBadge } from "@/components/ScoreBadge";
import { CuisineLabel, CuisineRow, KindLabel } from "@/components/KindLabel";
import { AddToTrip } from "@/components/AddToTrip";
import { MachineTranslation, TranslatedSummary } from "@/components/TranslatedSummary";
import { imageCors } from "@/lib/images";
import { localName } from "@/lib/names";

type Params = { locale: string; osmType: string; osmId: string };
const lang = (l: string): "tr" | "en" => (l === "en" ? "en" : "tr");

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { locale, osmType, osmId } = await params;
  const d = await getPlaceDetail(osmType, osmId, lang(locale)).catch(() => null);
  if (!d) return {};
  // Açıklama her zaman sayfanın dilinde: özet o dilde değilse çeviri ya da Wikidata tanımı
  const sameLang = d.summary?.lang === lang(locale) ? d.summary.extract : null;
  return {
    title: d.place.names[lang(locale)] ?? d.place.name,
    description: (sameLang ?? d.translated ?? d.description ?? undefined)?.slice(0, 160),
  };
}

export default async function PlacePage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<{ city?: string }>;
}) {
  const { locale, osmType, osmId } = await params;
  const { city: cityId } = await searchParams;
  setRequestLocale(locale);
  const l = lang(locale);
  const t = await getTranslations("place");
  const ts = await getTranslations("score");

  let upstreamFailed = false;
  const [detail, city] = await Promise.all([
    getPlaceDetail(osmType, osmId, l).catch((err) => {
      // Yer önbellekte yok ve OSM sunucularına ulaşılamadı: 404 değil, "tekrar dene"
      console.error("[place]", err);
      upstreamFailed = true;
      return null;
    }),
    cityId ? resolveCity(cityId, l).catch(() => null) : Promise.resolve(null),
  ]);
  if (!detail && upstreamFailed) {
    const tc = await getTranslations("city");
    return (
      <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
        <p className="text-sm text-muted">{tc("error")}</p>
        <Link
          href={{ pathname: `/place/${osmType}/${osmId}`, query: cityId ? { city: cityId } : {} }}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink"
        >
          {tc("retry")}
        </Link>
      </main>
    );
  }
  if (!detail) notFound();

  const { place, summary } = detail;
  const name = place.names[l] ?? place.name;
  const altName = name !== place.name ? place.name : null;
  const image = summary?.image ?? null;
  const hoursCtx = { lat: place.lat, lng: place.lng, country: detail.country, timezone: detail.timezone };
  const website = place.website ? safeUrl(place.website.split(";")[0].trim()) : null;
  const fmt = new Intl.NumberFormat(locale, { notation: "compact" });

  return (
    <>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {city && (
          <Link
            href={{ pathname: `/city/${city.id}`, query: { cat: place.category } }}
            className="mb-5 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-accent md:min-h-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            {t("back", { city: localName(city, locale) })}
          </Link>
        )}

        {/* Başlık bölümü: poster + ad + puanlar */}
        <section className="flex flex-col gap-6 sm:flex-row">
          <div className="relative aspect-[3/4] w-full shrink-0 overflow-hidden rounded-2xl border border-line bg-panel sm:w-56">
            {image ? (
              <img src={image} alt={name} fetchPriority="high" crossOrigin={imageCors(image)} className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full w-full place-items-center text-muted">
                <CategoryIcon category={place.category} className="h-16 w-16" />
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <div>
              <p className="text-sm font-semibold text-accent">
                <KindLabel kind={place.kind} category={place.category} />
                <span className="text-muted">
                  <CuisineLabel cuisine={place.cuisine} prefix=" · " />
                </span>
              </p>
              <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{name}</h1>
              {altName && <p className="mt-1 text-muted">{altName}</p>}
              {place.address && <p className="mt-2 text-sm text-[#c9cfd9]">{place.address}</p>}
              <div className="mt-4">
                <AddToTrip placeId={place.id} cityName={localName(city ?? detail.nearCity, locale)} />
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-x-10 gap-y-5 rounded-2xl border border-line bg-panel p-5">
              <ScoreBadge
                variant="wiki"
                label={ts("wiki")}
                value={detail.wikiScore}
                help={ts("wikiHelp")}
                sub={
                  detail.pageviews != null && detail.sitelinks != null
                    ? `${fmt.format(detail.pageviews)} 👁 · ${detail.sitelinks} 🌐`
                    : undefined
                }
              />
              <RatingWidget placeId={place.id} initial={detail.user} />
            </div>
            {detail.wikiScore == null && <p className="text-xs text-muted">{t("noWiki")}</p>}
          </div>
        </section>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-6">
            {summary && summary.lang === l && (
              <section className="rounded-2xl border border-line bg-panel p-5">
                <h2 className="text-lg font-bold">{t("about")}</h2>
                <p className="mt-3 leading-relaxed text-[#d4d9e1]">{summary.extract}</p>
                <a
                  href={summary.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline md:inline-block md:min-h-0"
                >
                  {t("readMore")} ↗
                </a>
              </section>
            )}
            {/* Kullanıcının dilinde madde yok: özgün metin yerine yerel makine çevirisi */}
            {summary && summary.lang !== l && (
              <section className="rounded-2xl border border-line bg-panel p-5">
                <h2 className="text-lg font-bold">{t("about")}</h2>
                {detail.description && <p className="mt-2 text-sm italic text-muted">{detail.description}</p>}
                {detail.translated ? (
                  <MachineTranslation text={detail.translated} url={summary.url} />
                ) : detail.translatable && place.wikidata ? (
                  <TranslatedSummary qid={place.wikidata} fallbackUrl={summary.url} />
                ) : (
                  <a
                    href={summary.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline md:inline-block md:min-h-0"
                  >
                    {t("readMoreEn")} ↗
                  </a>
                )}
              </section>
            )}
            {(place.openingHours || place.category !== "historic") && (
              <OpeningHours raw={place.openingHours} ctx={hoursCtx} />
            )}
          </div>

          <aside className="flex flex-col gap-6">
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="text-lg font-bold">{t("details")}</h2>
              <dl className="mt-3 space-y-3 text-sm">
                <Row label={t("type")}>
                  <KindLabel kind={place.kind} category={place.category} />
                </Row>
                {place.address && <Row label={t("address")}>{place.address}</Row>}
                {website && (
                  <Row label={t("website")}>
                    <a href={website.href} target="_blank" rel="noopener noreferrer nofollow" className="-my-3 inline-block py-3 text-accent hover:underline md:my-0 md:py-0">
                      {website.host.replace(/^www\./, "")}
                    </a>
                  </Row>
                )}
                {place.phone && (
                  <Row label={t("phone")}>
                    <a href={`tel:${place.phone.split(";")[0].replace(/\s/g, "")}`} className="-my-3 inline-block py-3 hover:underline md:my-0 md:py-0">
                      {place.phone.split(";")[0]}
                    </a>
                  </Row>
                )}
                {place.cuisine && (
                  <CuisineRow label={t("cuisine")} cuisine={place.cuisine} />
                )}
              </dl>
            </section>
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h2 className="mb-3 text-lg font-bold">{t("map")}</h2>
              <MiniMapLazy lat={place.lat} lng={place.lng} />
              <div className="mt-3 flex flex-wrap gap-x-4 text-sm md:gap-4">
                <a
                  href={`https://www.openstreetmap.org/${place.osmType}/${place.osmId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-accent hover:underline md:inline md:min-h-0"
                >
                  {t("openInOsm")} ↗
                </a>
                <a
                  href={`https://www.openstreetmap.org/directions?to=${place.lat}%2C${place.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-accent hover:underline md:inline md:min-h-0"
                >
                  {t("directions")} ↗
                </a>
              </div>
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[90px_1fr] gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Sadece http(s) bağlantılarına izin verir; protokolsüz değerlere https ekler */
function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return u.protocol === "http:" || u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}
