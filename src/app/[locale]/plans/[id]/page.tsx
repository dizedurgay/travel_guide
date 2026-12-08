import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSessionUser } from "@/lib/auth";
import { requirePageUser } from "@/lib/require-page-user";
import { getTrip } from "@/lib/trips";
import { TripBoard } from "@/components/TripBoard";

type Params = { locale: string; id: string };


// Oturuma bağlı: her istekte sunucuda oluşturulur (statik önbelleğe girmez)
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params;
  const user = await getSessionUser().catch(() => null);
  const trip = user && /^\d{1,9}$/.test(id) ? await getTrip(user.id, Number(id)) : null;
  return { title: trip?.name, robots: { index: false } };
}

export default async function TripPage({ params }: { params: Promise<Params> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requirePageUser(locale, `/plans/${id}`);
  // Başkasının planı da "bulunamadı" görünür (var olduğu bile sızmasın)
  const trip = /^\d{1,9}$/.test(id) ? await getTrip(user.id, Number(id)) : null;
  if (!trip) notFound();
  const t = await getTranslations("trips");
  const fmt = (d: string) => {
    const [y, m, dd] = d.split("-").map(Number);
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(y, m - 1, dd)),
    );
  };
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <Link href="/plans" className="no-print mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted hover:text-accent md:min-h-0">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M15 18l-6-6 6-6" />
        </svg>
        {t("back")}
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight">{trip.name}</h1>
      <p className="mt-1 text-sm text-muted">
        {trip.firstDate && trip.lastDate
          ? trip.firstDate === trip.lastDate
            ? fmt(trip.firstDate)
            : t("dates", { from: fmt(trip.firstDate), to: fmt(trip.lastDate) })
          : t("noDates")}
        {" · "}
        {t("items", { count: trip.itemCount })}
        {trip.cities.length > 0 && ` · ${trip.cities.join(", ")}`}
      </p>
      <TripBoard initial={trip} />
    </main>
  );
}
