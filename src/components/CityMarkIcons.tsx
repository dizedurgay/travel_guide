"use client";

import { useTranslations } from "next-intl";
import { markKey, type MarkStatus } from "@/lib/travel-map";
import type { City } from "@/lib/types";
import { useSession } from "./SessionProvider";

/** Şehir listesindeki küçük "gittim / gitmek istiyorum" simgeleri */
export function CityMarkIcons({ city }: { city: City }) {
  const t = useTranslations("marks");
  const { user, marks, mark, goLogin } = useSession();
  const status = marks.find((m) => markKey(m.kind, m.ref) === markKey("city", city.id))?.status ?? null;

  function toggle(s: MarkStatus) {
    if (!user) return goLogin({ mark: `city:${city.id}:${s}` });
    mark("city", city.id, status === s ? null : s, {
      country: city.country,
      name: city.name,
      nameTr: city.names?.tr,
      lat: city.lat,
      lng: city.lng,
    });
  }

  const btn = "grid h-7 w-7 place-items-center rounded-full transition";
  return (
    <div className="flex shrink-0 items-center gap-0.5 pr-1">
      <button
        type="button"
        aria-pressed={status === "visited"}
        aria-label={`${t("visited")}: ${city.names?.tr ?? city.name}`}
        title={t("visitedTitle")}
        onClick={() => toggle("visited")}
        className={`${btn} ${status === "visited" ? "bg-visited text-black" : "text-muted/60 hover:bg-ink hover:text-visited"}`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
          <path d="m5 12 5 5 9-10" />
        </svg>
      </button>
      <button
        type="button"
        aria-pressed={status === "wish"}
        aria-label={`${t("wish")}: ${city.names?.tr ?? city.name}`}
        title={t("wishTitle")}
        onClick={() => toggle("wish")}
        className={`${btn} ${status === "wish" ? "bg-wish text-black" : "text-muted/60 hover:bg-ink hover:text-wish"}`}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill={status === "wish" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" />
        </svg>
      </button>
    </div>
  );
}
