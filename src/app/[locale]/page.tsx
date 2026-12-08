import { setRequestLocale } from "next-intl/server";
import { GlobeExplorer } from "@/components/GlobeExplorer";
import { listCountries } from "@/lib/countries";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="flex h-[calc(100dvh-4rem)] flex-col">
      <GlobeExplorer countryList={listCountries(locale === "en" ? "en" : "tr")} />
    </main>
  );
}
