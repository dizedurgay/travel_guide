import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { GlobeExplorer } from "@/components/GlobeExplorer";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="flex h-[calc(100dvh-4rem)] flex-col">
      {/* GlobeExplorer ?country= parametresini okur (useSearchParams) */}
      <Suspense fallback={null}>
        <GlobeExplorer />
      </Suspense>
    </main>
  );
}
