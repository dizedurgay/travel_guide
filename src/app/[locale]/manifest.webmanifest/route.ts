import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { buildManifest } from "@/lib/manifest";

// /tr/manifest.webmanifest, /en/manifest.webmanifest (middleware noktalı yolları atladığı için doğrudan buraya gelir)
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return new Response("Not found", { status: 404 });
  const t = await getTranslations({ locale, namespace: "meta" });
  return new Response(JSON.stringify(buildManifest(locale, t("description"))), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
  });
}
