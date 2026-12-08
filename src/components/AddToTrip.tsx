"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import type { TripSummary } from "@/lib/trip-types";
import { useSession } from "./SessionProvider";

const OPEN_PARAM = "addTrip";

/** Yer sayfasındaki "Plana ekle" düğmesi ve plan seçme menüsü */
export function AddToTrip({ placeId, cityName }: { placeId: string; cityName: string }) {
  const t = useTranslations("trips");
  const { user, goLogin, refresh } = useSession();
  const [open, setOpen] = useState(false);
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  const [inTrips, setInTrips] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<number | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState(() => t("defaultName", { city: cityName }));
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/trips?placeId=${encodeURIComponent(placeId)}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { trips: TripSummary[]; containing: number[] };
    setTrips(data.trips);
    setInTrips(new Set(data.containing));
  }, [placeId]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // Girişten dönüşte menüyü kendiliğinden aç (?addTrip=1)
  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(OPEN_PARAM)) return;
    url.searchParams.delete(OPEN_PARAM);
    window.history.replaceState(null, "", url);
    setOpen(true);
  }, [user]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function toggle(tripId: number) {
    setBusy(tripId);
    setError(null);
    const has = inTrips.has(tripId);
    const res = has
      ? await fetch(`/api/trips/${tripId}/items?placeId=${encodeURIComponent(placeId)}`, { method: "DELETE" })
      : await fetch(`/api/trips/${tripId}/items`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ placeId }),
        });
    if (!res.ok) setError(res.status === 409 ? t("limit") : t("saveError"));
    await Promise.all([load(), refresh()]);
    setBusy(null);
  }

  async function createAndAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setBusy("new");
    setError(null);
    const res = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const { trip } = (await res.json()) as { trip: TripSummary };
      await fetch(`/api/trips/${trip.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId }),
      });
    } else setError(res.status === 409 ? t("limit") : t("saveError"));
    await Promise.all([load(), refresh()]);
    setBusy(null);
  }

  const count = inTrips.size;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        disabled={user === undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (user ? setOpen((o) => !o) : goLogin({ [OPEN_PARAM]: "1" }))}
        className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition md:min-h-0 disabled:opacity-50 ${
          count ? "border border-accent text-accent hover:bg-accent/10" : "bg-accent text-accent-ink hover:brightness-110"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
          {count ? <path d="m5 12 5 5 9-10" /> : <path d="M12 5v14M5 12h14" />}
        </svg>
        {count ? t("inTrips", { count }) : t("addToTrip")}
      </button>

      {open && user && (
        <div
          role="dialog"
          aria-label={t("chooseTrips")}
          className="absolute left-0 top-12 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-panel p-3 shadow-2xl"
        >
          <p className="px-1 pb-2 text-xs font-bold uppercase tracking-wider text-muted">{t("chooseTrips")}</p>
          {trips === null ? (
            <div className="m-1 h-9 animate-pulse rounded-lg bg-panel-2" />
          ) : (
            <ul className="scrollbar-thin max-h-60 overflow-y-auto">
              {trips.map((trip) => (
                <li key={trip.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-panel-2 md:min-h-0">
                    <input
                      type="checkbox"
                      checked={inTrips.has(trip.id)}
                      disabled={busy !== null}
                      onChange={() => toggle(trip.id)}
                      className="h-4 w-4 accent-[#f5c518]"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{trip.name}</span>
                    <span className="text-xs text-muted">{t("items", { count: trip.itemCount })}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={createAndAdd} className="mt-2 border-t border-line pt-3">
            <label className="text-xs font-semibold text-muted" htmlFor="new-trip-name">
              {t("addNew")}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="new-trip-name"
                value={newName}
                maxLength={80}
                onChange={(e) => setNewName(e.target.value)}
                className="field"
              />
              <button
                type="submit"
                disabled={busy !== null || !newName.trim()}
                className="shrink-0 rounded-lg bg-accent px-3 text-sm font-bold text-accent-ink disabled:opacity-50"
              >
                {t("create")}
              </button>
            </div>
          </form>
          {error && <p className="mt-2 text-xs text-closed">{error}</p>}
          <Link href="/plans" className="mt-1 block py-3.5 text-center text-xs font-semibold text-accent hover:underline md:mt-3 md:py-0">
            {t("title")} →
          </Link>
        </div>
      )}
    </div>
  );
}
