"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { Link } from "@/i18n/navigation";
import { travelStats } from "@/lib/travel-map";
import { useSession } from "./SessionProvider";

/** Girişli kullanıcıya dünyadaki renklerin anlamı ve sayılar */
export function MapLegend({ className = "" }: { className?: string }) {
  const t = useTranslations("marks");
  const { user, marks } = useSession();
  const stats = useMemo(() => travelStats(marks), [marks]);
  if (!user) return null;
  return (
    <Link
      href="/account"
      className={`flex flex-col gap-1.5 rounded-xl border border-line bg-ink/80 px-3 py-2.5 text-xs backdrop-blur hover:border-muted ${className}`}
    >
      <span className="font-bold uppercase tracking-wider text-muted">{t("legendTitle")}</span>
      <span className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-sm bg-visited" aria-hidden />
        {t("legendVisited", { count: stats.visitedCountries })}
      </span>
      <span className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-sm bg-wish" aria-hidden />
        {t("legendWish", { count: stats.wishCountries })}
      </span>
    </Link>
  );
}
