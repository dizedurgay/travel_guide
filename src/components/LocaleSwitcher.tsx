"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LocaleSwitcher() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("language")}
      className={`flex shrink-0 rounded-lg border border-line p-0.5 text-xs font-bold ${pending ? "opacity-60" : ""}`}
    >
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={l === locale}
          onClick={() => {
            const qs = search.toString();
            start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { locale: l }));
          }}
          className={`min-h-11 min-w-11 rounded-md px-2.5 py-1.5 uppercase transition md:min-h-0 md:min-w-0 ${
            l === locale ? "bg-accent text-accent-ink" : "text-muted hover:text-white"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
