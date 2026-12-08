"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { markKey, type MarkKind, type MarkStatus, type TravelMark } from "@/lib/travel-map";
import { useSession } from "./SessionProvider";

type Props = {
  kind: MarkKind;
  refId: string;
  /** İyimser güncelleme için görünen bilgiler (sunucu kendi verisiyle doğrular) */
  preview?: Partial<TravelMark>;
  size?: "sm" | "md";
  className?: string;
};

function Check() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}
function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
    </svg>
  );
}

/** "Gittim" / "Gitmek istiyorum" geçiş düğmeleri (ülke ya da şehir için) */
export function TravelMarkButtons({ kind, refId, preview, size = "md", className = "" }: Props) {
  const t = useTranslations("marks");
  const { user, marks, mark, goLogin } = useSession();
  const [error, setError] = useState(false);
  const current = marks.find((m) => markKey(m.kind, m.ref) === markKey(kind, refId))?.status ?? null;

  async function toggle(status: MarkStatus) {
    setError(false);
    if (!user) {
      goLogin({ mark: `${kind}:${refId}:${status}` });
      return;
    }
    const ok = await mark(kind, refId, current === status ? null : status, preview);
    if (!ok) setError(true);
  }

  const pad = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm";
  const base = `inline-flex min-h-11 items-center gap-1.5 rounded-full border font-semibold transition md:min-h-0 ${pad}`;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        aria-pressed={current === "visited"}
        title={user ? t("visitedTitle") : t("loginToMark")}
        onClick={() => toggle("visited")}
        className={`${base} ${
          current === "visited"
            ? "border-visited bg-visited text-black"
            : "border-line text-muted hover:border-visited hover:text-white"
        }`}
      >
        <Check />
        {t("visited")}
      </button>
      <button
        type="button"
        aria-pressed={current === "wish"}
        title={user ? t("wishTitle") : t("loginToMark")}
        onClick={() => toggle("wish")}
        className={`${base} ${
          current === "wish" ? "border-wish bg-wish text-black" : "border-line text-muted hover:border-wish hover:text-white"
        }`}
      >
        <Star filled={current === "wish"} />
        {t("wish")}
      </button>
      {error && <span className="text-xs text-closed">{t("error")}</span>}
    </div>
  );
}
