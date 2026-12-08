"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { localName } from "@/lib/names";
import type { TripItemView, TripView, VisitCheck } from "@/lib/trip-types";
import { CategoryIcon } from "./CategoryIcon";
import { imageCors } from "@/lib/images";
import { useSession } from "./SessionProvider";
import { formatDay } from "./TripList";
import { useKindLabel } from "./useKindLabel";

const DURATIONS = [30, 45, 60, 90, 120, 180, 240, 300, 360, 480];

type SaveState = "idle" | "saving" | "saved" | "error";

/** Plan sayfası: tarih bekleyenler + gün gün zaman çizelgesi; her değişiklik anında kaydedilir */
export function TripBoard({ initial }: { initial: TripView }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const { refresh } = useSession();
  const [trip, setTrip] = useState(initial);
  const [save, setSave] = useState<SaveState>("idle");
  const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const { unscheduled, days } = useMemo(() => {
    const unscheduled = trip.items.filter((i) => !i.date);
    const byDay = new Map<string, TripItemView[]>();
    for (const it of trip.items) {
      if (!it.date) continue;
      byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
    }
    return { unscheduled, days: [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)) };
  }, [trip.items]);

  async function send(itemId: number, init: RequestInit) {
    setSave("saving");
    clearTimeout(savedTimer.current);
    try {
      const res = await fetch(`/api/trips/${trip.id}/items/${itemId}`, {
        ...init,
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { trip: TripView };
      setTrip(data.trip);
      setSave("saved");
      savedTimer.current = setTimeout(() => setSave("idle"), 1800);
      return true;
    } catch {
      setSave("error");
      return false;
    }
  }

  const patch = (itemId: number, body: Record<string, unknown>) =>
    send(itemId, { method: "PATCH", body: JSON.stringify(body) });

  async function remove(itemId: number) {
    if (await send(itemId, { method: "DELETE" })) refresh();
  }

  const dayTitle = (date: string) =>
    formatDay(date, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mt-6">
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-11 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-muted hover:text-white md:min-h-0"
        >
          {t("print")}
        </button>
        <span className="text-xs text-muted">{t("localTimeNote")}</span>
        <span role="status" aria-live="polite" className="ml-auto text-xs">
          {save === "saving" && <span className="text-muted">{t("saving")}</span>}
          {save === "saved" && <span className="text-open">{t("saved")}</span>}
          {save === "error" && <span className="text-closed">{t("saveError")}</span>}
        </span>
      </div>

      {!trip.items.length && (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">{t("emptyTrip")}</p>
      )}

      {unscheduled.length > 0 && (
        <section className="no-print mb-8 rounded-2xl border border-accent/40 bg-accent/5 p-4">
          <h2 className="text-lg font-bold">
            {t("unscheduled")} <span className="text-sm font-normal text-muted">({unscheduled.length})</span>
          </h2>
          <p className="mb-3 text-xs text-muted">{t("unscheduledHint")}</p>
          <ul className="flex flex-col gap-3">
            {unscheduled.map((it) => (
              <ItemCard key={it.id} item={it} onPatch={patch} onRemove={remove} />
            ))}
          </ul>
        </section>
      )}

      {days.map(([date, items], idx) => (
        <section key={date} className="mb-8">
          <h2 className="mb-3 flex items-baseline gap-3 text-lg font-bold">
            <span className="grid h-7 min-w-7 place-items-center rounded-full bg-accent px-2 text-sm text-accent-ink">
              {idx + 1}
            </span>
            <span className="first-letter:uppercase">{dayTitle(date)}</span>
            <span className="text-sm font-normal text-muted">{t("stops", { count: items.length })}</span>
          </h2>
          <ol className="relative flex flex-col gap-3 border-l-2 border-line pl-5">
            {items.map((it) => (
              <ItemCard key={it.id} item={it} onPatch={patch} onRemove={remove} timeline />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

const VISIT_STYLE: Record<VisitCheck, string> = {
  open: "bg-open/15 text-open",
  closed: "bg-closed/15 text-closed",
  partial: "bg-wish/15 text-wish",
  unknown: "bg-panel-2 text-muted",
};
const VISIT_KEY = { open: "visitOpen", closed: "visitClosed", partial: "visitPartial", unknown: "visitUnknown" } as const;

function ItemCard({
  item,
  onPatch,
  onRemove,
  timeline = false,
}: {
  item: TripItemView;
  onPatch: (id: number, body: Record<string, unknown>) => Promise<boolean>;
  onRemove: (id: number) => void;
  timeline?: boolean;
}) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const kindLabel = useKindLabel();
  const s = item.snapshot;
  const [note, setNote] = useState(item.note ?? "");
  const name = localName(s, locale);
  const durationLabel = (m: number) =>
    m < 60 ? t("minutes", { n: m }) : t("hours", { n: new Intl.NumberFormat(locale).format(m / 60) });

  return (
    <li className="print-plain relative rounded-xl border border-line bg-panel p-3">
      {timeline && (
        <span
          className={`absolute -left-[29px] top-5 h-3.5 w-3.5 rounded-full border-2 border-ink ${
            item.visit === "closed" || item.overlaps ? "bg-closed" : "bg-accent"
          }`}
          aria-hidden
        />
      )}
      <div className="flex gap-3">
        <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-panel-2">
          {s.thumb ? (
            <img src={s.thumb} alt="" loading="lazy" crossOrigin={imageCors(s.thumb)} className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center text-muted">
              <CategoryIcon category={s.category} className="h-5 w-5" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <Link href={`/place/${s.osmType}/${s.osmId}`} className="-my-2.5 min-w-0 flex-1 truncate py-2.5 font-semibold hover:text-accent md:my-0 md:py-0">
              {timeline && item.startTime && <span className="mr-2 tabular-nums text-accent">{item.startTime}</span>}
              {name}
            </Link>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              aria-label={`${t("remove")}: ${name}`}
              title={t("remove")}
              className="no-print -m-2.5 grid h-11 w-11 shrink-0 place-items-center rounded text-muted hover:bg-panel-2 hover:text-closed md:m-0 md:h-auto md:w-auto md:p-1"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <p className="truncate text-xs text-muted">
            {kindLabel(s.kind, s.category)}
            {s.city && ` · ${s.city}`}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {item.visit && (
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${VISIT_STYLE[item.visit]}`}>
                {t(VISIT_KEY[item.visit])}
              </span>
            )}
            {item.overlaps && (
              <span className="rounded-full bg-closed/15 px-2 py-0.5 text-[11px] font-semibold text-closed">{t("overlap")}</span>
            )}
            {item.date && !item.startTime && (
              <span className="rounded-full bg-panel-2 px-2 py-0.5 text-[11px] text-muted">{t("noTime")}</span>
            )}
          </div>
        </div>
      </div>

      <div className="no-print mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_120px_120px]">
        <label className="text-xs text-muted">
          {t("date")}
          <input
            type="date"
            value={item.date ?? ""}
            onChange={(e) => onPatch(item.id, { date: e.target.value || null })}
            className="field mt-1"
          />
        </label>
        <label className="text-xs text-muted">
          {t("time")}
          <input
            type="time"
            value={item.startTime ?? ""}
            onChange={(e) => onPatch(item.id, { startTime: e.target.value || null })}
            className="field mt-1"
          />
        </label>
        <label className="col-span-2 text-xs text-muted sm:col-span-1">
          {t("duration")}
          <select
            value={item.durationMin}
            onChange={(e) => onPatch(item.id, { durationMin: Number(e.target.value) })}
            className="field mt-1"
          >
            {[...new Set([...DURATIONS, item.durationMin])]
              .sort((a, b) => a - b)
              .map((m) => (
                <option key={m} value={m}>
                  {durationLabel(m)}
                </option>
              ))}
          </select>
        </label>
        <label className="col-span-2 text-xs text-muted sm:col-span-3">
          {t("note")}
          <input
            value={note}
            maxLength={500}
            placeholder={t("notePlaceholder")}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (item.note ?? "") && onPatch(item.id, { note: note || null })}
            className="field mt-1"
          />
        </label>
      </div>
      {item.note && <p className="mt-2 hidden text-sm print:block">{item.note}</p>}
      {timeline && item.startTime && (
        <p className="mt-1 hidden text-xs print:block">{durationLabel(item.durationMin)}</p>
      )}
    </li>
  );
}
