import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("errors");
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <div className="text-6xl font-extrabold text-accent">404</div>
      <h1 className="text-xl font-bold">{t("notFoundTitle")}</h1>
      <p className="text-muted">{t("notFoundBody")}</p>
      <Link href="/" className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink">
        {t("goHome")}
      </Link>
    </main>
  );
}
