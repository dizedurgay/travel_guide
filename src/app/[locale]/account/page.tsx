import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requirePageUser } from "@/lib/require-page-user";
import { AccountView } from "@/components/AccountView";


// Oturuma bağlı: her istekte sunucuda oluşturulur (statik önbelleğe girmez)
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return { title: t("title"), robots: { index: false } };
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requirePageUser(locale, "/account");
  const t = await getTranslations("account");
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
      <h1 className="text-3xl font-extrabold tracking-tight">{t("title")}</h1>
      <p className="mt-1 text-sm text-muted">
        {user.name ? `${user.name} · ` : ""}
        {t("subtitle")}
      </p>
      <AccountView />
    </main>
  );
}
