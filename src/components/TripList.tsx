"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { TripSummary } from "@/lib/trip-types";
import { useSession } from "./SessionProvider";

export function formatDay(date: string, locale: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Plan kartları: oluştur, yeniden adlandır, sil */
export function TripList({ initial }: { initial: TripSummary[] }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const { refresh } = useSession();
  const [trips, setTrips] = useState(initial);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const res = await fetch("/api/trips", { cache: "no-store" });
    if (res.ok) setTrips(((await res.json()) as { trips: TripSummary[] }).trips);
    refresh();
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    const res = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    });
    if (!res.ok) return setError(res.status === 409 ? t("limit") : t("saveError"));
    setName("");
    reload();
  }

  async function rename(id: number) {
    if (!editName.trim()) return;
    const res = await fetch(`/api/trips/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editName.trim() }),
    });
    if (!res.ok) return setError(t("saveError"));
    setEditing(null);
    reload();
  }

  async function remove(trip: TripSummary) {
    if (!window.confirm(t("confirmDelete", { name: trip.name }))) return;
    const res = await fetch(`/api/trips/${trip.id}`, { method: "DELETE" });
    if (!res.ok) return setError(t("saveError"));
    reload();
  }

  return (
    <div className="mt-6">
      <form onSubmit={create} className="flex max-w-lg gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder={t("namePlaceholder")}
          aria-label={t("new")}
          className="field"
        />
        <button
          type="submit"
          disabled={!name.trim()}
          className="shrink-0 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink disabled:opacity-50"
        >
          {t("create")}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-closed">{error}</p>}

      {!trips.length ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((trip) => (
            <li key={trip.id} className="flex flex-col rounded-2xl border border-line bg-panel p-4">
              {editing === trip.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    rename(trip.id);
                  }}
                  className="flex gap-2"
                >
                  <input
                    autoFocus
                    value={editName}
                    maxLength={80}
                    onChange={(e) => setEditName(e.target.value)}
                    className="field"
                    aria-label={t("rename")}
                  />
                  <button type="submit" className="rounded-lg bg-accent px-3 text-xs font-bold text-accent-ink">
                    {t("save")}
                  </button>
                  <button type="button" onClick={() => setEditing(null)} className="text-xs text-muted">
                    {t("cancel")}
                  </button>
                </form>
              ) : (
                <Link href={`/plans/${trip.id}`} className="-my-2 inline-block py-2 text-lg font-bold hover:text-accent md:my-0 md:py-0">
                  {trip.name}
                </Link>
              )}
              <p className="mt-1 text-sm text-muted">
                {trip.firstDate && trip.lastDate
                  ? trip.firstDate === trip.lastDate
                    ? formatDay(trip.firstDate, locale)
                    : t("dates", { from: formatDay(trip.firstDate, locale), to: formatDay(trip.lastDate, locale) })
                  : t("noDates")}
              </p>
              {trip.cities.length > 0 && <p className="mt-1 truncate text-sm">{trip.cities.join(" · ")}</p>}
              <p className="mt-3 text-xs text-muted">
                {t("items", { count: trip.itemCount })} · {t("scheduled", { count: trip.scheduledCount })}
              </p>
              <div className="mt-4 flex items-center gap-3 border-t border-line pt-3 text-xs">
                <Link href={`/plans/${trip.id}`} className="-my-3.5 py-3.5 font-bold text-accent hover:underline md:my-0 md:py-0">
                  {t("open")}
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(trip.id);
                    setEditName(trip.name);
                  }}
                  className="-my-3.5 py-3.5 text-muted hover:text-white md:my-0 md:py-0"
                >
                  {t("rename")}
                </button>
                <button type="button" onClick={() => remove(trip)} className="-my-3.5 ml-auto min-w-11 py-3.5 text-right text-muted hover:text-closed md:my-0 md:min-w-0 md:py-0">
                  {t("delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
