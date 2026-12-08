import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { OfflinePages } from "@/components/OfflinePages";

// Service worker kurulumda önbelleğe alır; internet yokken açılamayan sayfaların yerine gösterilir
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pwa" });
  return { title: t("offlineTitle"), robots: { index: false } };
}

export default async function OfflinePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pwa");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-4 px-4 py-16 text-center">
      <svg viewBox="0 0 24 24" className="h-14 w-14 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <path d="M2 8.8a15 15 0 0 1 20 0M5 12.6a10 10 0 0 1 14 0M8.5 16.4a5 5 0 0 1 7 0" />
        <circle cx="12" cy="20" r="1" fill="currentColor" />
        <path d="M3 3l18 18" />
      </svg>
      <h1 className="text-2xl font-bold">{t("offlineTitle")}</h1>
      <p className="text-muted">{t("offlineBody")}</p>
      <OfflinePages locale={locale} />
    </main>
  );
}
