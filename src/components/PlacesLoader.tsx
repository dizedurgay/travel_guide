"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Category, City, RankedPlace } from "@/lib/types";
import { PlaceTable } from "./PlaceTable";

type Props = {
  city: City;
  category: Category;
  initial: { status: "pending"; elapsedMs: number } | { status: "error"; error: string };
};

type Resp =
  | { status: "ready"; places: RankedPlace[]; stale: boolean }
  | { status: "pending"; elapsedMs: number }
  | { status: "error"; error: string };

const POLL_MS = 3000;

/**
 * Veri önbellekte yokken gösterilir: sunucu veriyi arka planda toplarken /api/places'i yoklar,
 * hazır olunca listeyi gösterir. Sayfa hiçbir zaman Overpass'ı beklemez.
 */
export function PlacesLoader({ city, category, initial }: Props) {
  const t = useTranslations("city");
  const locale = useLocale();
  const [state, setState] = useState<Resp>(initial);
  const [elapsed, setElapsed] = useState(initial.status === "pending" ? initial.elapsedMs : 0);
  const startRef = useRef(Date.now() - elapsed);
  const [attempt, setAttempt] = useState(0);

  const poll = useCallback(
    async (signal: AbortSignal): Promise<Resp | null> => {
      try {
        const res = await fetch(
          `/api/places?cityId=${encodeURIComponent(city.id)}&category=${category}&lang=${locale}`,
          { signal, cache: "no-store" },
        );
        const data = (await res.json().catch(() => ({}))) as Partial<Resp> & { error?: string };
        // 400/404 gibi yanıtlarda "status" alanı yok: sonsuza dek "toplanıyor" göstermek yerine hata
        if (data.status !== "ready" && data.status !== "pending" && data.status !== "error") {
          return { status: "error", error: data.error ?? `HTTP ${res.status}` } as Resp;
        }
        return data as Resp;
      } catch {
        return null; // ağ hatası ya da iptal: bir sonraki turda tekrar dene
      }
    },
    [city.id, category, locale],
  );

  useEffect(() => {
    if (state.status !== "pending") return;
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      const r = await poll(ctrl.signal);
      if (!r || ctrl.signal.aborted) return setAttempt((a) => a + 1);
      if (r.status === "pending") startRef.current = Date.now() - r.elapsedMs;
      setState(r);
      setAttempt((a) => a + 1);
    }, POLL_MS);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [state, attempt, poll]);

  // Saniye sayacı
  useEffect(() => {
    if (state.status !== "pending") return;
    const id = setInterval(() => setElapsed(Date.now() - startRef.current), 1000);
    return () => clearInterval(id);
  }, [state.status]);

  if (state.status === "ready") return <PlaceTable places={state.places} city={city} category={category} />;

  if (state.status === "error") {
    return (
      <div className="rounded-2xl border border-closed/40 bg-closed/10 p-6 text-center">
        <p className="text-sm">{t("error")}</p>
        <button
          onClick={() => {
            startRef.current = Date.now();
            setElapsed(0);
            setState({ status: "pending", elapsedMs: 0 });
          }}
          className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink"
        >
          {t("retry")}
        </button>
      </div>
    );
  }

  const seconds = Math.floor(elapsed / 1000);
  return (
    <div>
      <div className="mb-4 rounded-2xl border border-line bg-panel p-5">
        <p className="flex items-center gap-2 font-semibold">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          {t("pendingTitle")}
          <span className="ml-auto tabular-nums text-sm font-medium text-muted">{t("seconds", { seconds })}</span>
        </p>
        <p className="mt-2 text-sm text-muted">{t("pendingBody")}</p>
        {seconds >= 20 && <p className="mt-2 text-sm text-muted">{t("pendingSlow")}</p>}
      </div>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 p-4">
            <div className="h-6 w-8 animate-pulse rounded bg-panel-2" />
            <div className="h-20 w-14 animate-pulse rounded-md bg-panel-2" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 animate-pulse rounded bg-panel-2" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-panel-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
