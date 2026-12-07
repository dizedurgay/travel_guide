"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Link } from "@/i18n/navigation";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
      <h1 className="text-xl font-bold">{t("errorTitle")}</h1>
      <p className="text-muted">{t("errorBody")}</p>
      <div className="flex gap-3">
        <button onClick={reset} className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink">
          {t("retry")}
        </button>
        <Link href="/" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold">
          {t("goHome")}
        </Link>
      </div>
    </main>
  );
}
