import { useTranslations } from "next-intl";

export function Footer() {
  const t = useTranslations("footer");
  return (
    <footer className="mt-auto border-t border-line">
      <p className="mx-auto max-w-7xl px-4 py-6 text-xs leading-relaxed text-muted">{t("data")}</p>
    </footer>
  );
}
