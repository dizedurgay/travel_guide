"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { RatingSummary } from "@/lib/types";
import { ScoreBadge } from "./ScoreBadge";

type Props = { placeId: string; initial: RatingSummary };

/** Kullanıcı puanı rozeti + 1–10 arası puan verme (hesapsız, cihaz başına tek oy) */
export function RatingWidget({ placeId, initial }: Props) {
  const t = useTranslations("place");
  const ts = useTranslations("score");
  const tt = useTranslations("table");
  const tr = useTranslations("rating");
  const [summary, setSummary] = useState(initial);
  const [mine, setMine] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error" | "limited">("idle");

  useEffect(() => {
    fetch(`/api/ratings?placeId=${encodeURIComponent(placeId)}`)
      .then((r) => r.json())
      .then((d: { summary: RatingSummary; mine: number | null }) => {
        setSummary(d.summary);
        setMine(d.mine);
      })
      .catch(() => {});
  }, [placeId]);

  async function send(score: number | null) {
    setStatus("saving");
    try {
      const res =
        score == null
          ? await fetch(`/api/ratings?placeId=${encodeURIComponent(placeId)}`, { method: "DELETE" })
          : await fetch("/api/ratings", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ placeId, score }),
            });
      if (res.status === 429) return setStatus("limited");
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { summary: RatingSummary; mine: number | null };
      setSummary(d.summary);
      setMine(d.mine);
      setStatus(score == null ? "idle" : "saved");
    } catch {
      setStatus("error");
    }
  }

  const shown = hover ?? mine ?? 0;

  return (
    <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
      <ScoreBadge
        variant="user"
        label={ts("user")}
        value={summary.avg}
        help={ts("userHelp")}
        sub={tt("votes", { count: summary.count })}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
          {mine ? t("yourScore", { score: mine }) : t("rateTitle")}
        </span>
        <div className="flex" onMouseLeave={() => setHover(null)} role="radiogroup" aria-label={t("rateTitle")}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={mine === n}
              aria-label={tr("aria", { n })}
              disabled={status === "saving"}
              onMouseEnter={() => setHover(n)}
              onFocus={() => setHover(n)}
              onClick={() => send(n)}
              className="grid h-11 w-8 place-items-center text-sky-400 transition hover:scale-110 disabled:opacity-50 sm:h-auto sm:w-auto sm:p-0.5"
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6 sm:h-7 sm:w-7">
                <path
                  d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"
                  fill={n <= shown ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
              </svg>
            </button>
          ))}
          <span className="ml-2 self-center text-lg font-bold tabular-nums">{shown ? shown : ""}</span>
        </div>
        <span className="min-h-4 text-xs text-muted">
          {status === "saved" && <span className="text-open">{t("thanks")}</span>}
          {status === "error" && <span className="text-closed">{t("rateError")}</span>}
          {status === "limited" && <span className="text-closed">{t("rateLimited")}</span>}
          {status === "idle" && !mine && t("rateHint")}
          {mine != null && status !== "saving" && (
            <button onClick={() => send(null)} className="-my-3.5 ml-2 inline-block py-3.5 underline hover:text-white md:my-0 md:py-0">
              {t("removeRating")}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
