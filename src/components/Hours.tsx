"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { evaluateHours, isOpenEndComment, type HoursContext, type HoursInfo } from "@/lib/hours";

/** Saat hesabı sunucu ile tarayıcı arasında farklı çıkabileceği için sadece tarayıcıda, dakikada bir yapılır */
function useHours(raw: string | undefined, ctx: HoursContext): HoursInfo | null {
  const [tick, setTick] = useState<number | null>(null);
  useEffect(() => {
    setTick(Date.now());
    const id = setInterval(() => setTick(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const { lat, lng, country, timezone } = ctx;
  return useMemo(
    () => (tick == null ? null : evaluateHours(raw, { lat, lng, country, timezone }, new Date(tick))),
    [raw, lat, lng, country, timezone, tick],
  );
}

const weekdayNames = (locale: string, style: "long" | "short") =>
  Array.from({ length: 7 }, (_, i) =>
    // 1 Ocak 2024 Pazartesi
    new Intl.DateTimeFormat(locale, { weekday: style }).format(new Date(2024, 0, 1 + i)),
  );

function useNextLabel(info: HoursInfo | null) {
  const t = useTranslations("hours");
  const locale = useLocale();
  if (!info || info.status !== "ok" || info.alwaysOpen || !info.nextChange) return null;
  if (!info.open && info.unknown) return null; // açık uçlu: kapanış belirsiz
  if (info.open) return t("closesAt", { time: info.nextChange });
  if (info.nextChangeInDays === 0) return t("opensAt", { time: info.nextChange });
  if (info.nextChangeInDays === 1) return t("opensTomorrow", { time: info.nextChange });
  const now = new Date();
  const day = new Intl.DateTimeFormat(locale, { weekday: "long" }).format(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + (info.nextChangeInDays ?? 0)),
  );
  return t("opensOn", { day, time: info.nextChange });
}

type OkInfo = Extract<HoursInfo, { status: "ok" }>;

/** Rozet durumu: açık uçlu saatlerde ("12:00+") kütüphane "kapalı + belirsiz" döner; bunu kapalı gösterme */
function stateOf(info: OkInfo): "always" | "open" | "openEnd" | "closed" {
  if (info.alwaysOpen) return "always";
  if (info.open) return "open";
  if (info.unknown) return "openEnd";
  return "closed";
}

function useStateLabel() {
  const t = useTranslations("hours");
  return (info: OkInfo) => {
    const st = stateOf(info);
    return {
      label: { always: t("alwaysOpen"), open: t("openNow"), openEnd: t("openEndBadge"), closed: t("closedNow") }[st],
      text: st === "closed" ? "text-closed" : st === "openEnd" ? "text-wish" : "text-open",
      pill: st === "closed" ? "bg-closed/15 text-closed" : st === "openEnd" ? "bg-wish/15 text-wish" : "bg-open/15 text-open",
    };
  };
}

/** "Europe/Istanbul" yerine kullanıcının dilinde saat dilimi adı (ör. "Türkiye Saati") */
function zoneName(timezone: string, locale: string): string {
  try {
    const part = new Intl.DateTimeFormat(locale, { timeZone: timezone, timeZoneName: "longGeneric" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? timezone;
  } catch {
    return timezone.replace(/_/g, " ");
  }
}

/** Listelerde kullanılan küçük açık/kapalı rozeti */
export function HoursBadge({ raw, ctx }: { raw?: string; ctx: HoursContext }) {
  const t = useTranslations("hours");
  const info = useHours(raw, ctx);
  const next = useNextLabel(info);
  const stateLabel = useStateLabel();
  // Durum tarayıcıda hesaplanır; yer ayrılmazsa iki satır sonradan gelip listeyi kaydırır
  if (!info) return <span className="flex min-h-[29px] items-start"><span className="mt-0.5 h-3 w-16 animate-pulse rounded bg-panel-2" /></span>;
  if (info.status !== "ok") return <span className="block min-h-[29px] text-xs text-muted">{t("noInfo")}</span>;
  const st = stateLabel(info);
  return (
    <span className="flex min-h-[29px] flex-col leading-tight">
      <span className={`text-xs font-semibold ${st.text}`}>{st.label}</span>
      {next && <span className="text-[11px] text-muted">{next}</span>}
    </span>
  );
}

/** Yer detayında haftalık açılış/kapanış tablosu */
export function OpeningHours({ raw, ctx }: { raw?: string; ctx: HoursContext }) {
  const t = useTranslations("hours");
  const locale = useLocale();
  const info = useHours(raw, ctx);
  const next = useNextLabel(info);
  const stateLabel = useStateLabel();
  const days = useMemo(() => weekdayNames(locale, "long"), [locale]);
  const st = info?.status === "ok" ? stateLabel(info) : null;

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{t("title")}</h2>
        {st && (
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${st.pill}`}>
            {st.label}
            {next && <span className="font-medium"> · {next}</span>}
          </span>
        )}
      </div>

      {!info && <div className="mt-4 h-40 animate-pulse rounded-lg bg-panel-2" />}
      {info?.status === "none" && <p className="mt-3 text-sm text-muted">{t("noInfo")}</p>}
      {info?.status === "invalid" && (
        <>
          <p className="mt-3 text-sm text-muted">{t("invalid")}</p>
          <Technical raw={info.raw} />
        </>
      )}
      {info?.status === "ok" && (
        <>
          <table className="mt-4 w-full text-sm">
            <tbody>
              {info.week.map((d) => (
                <tr
                  key={d.weekday}
                  className={`border-b border-line/60 last:border-0 ${d.isToday ? "font-semibold text-white" : "text-[#c9cfd9]"}`}
                >
                  <td className="py-2 pr-4">
                    {d.isToday && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-accent align-middle" />}
                    {days[d.weekday]}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {d.allDay ? (
                      t("allDay")
                    ) : d.ranges.length ? (
                      d.ranges.map((r) => `${r.from}–${r.to}`).join(", ")
                    ) : (
                      <span className="text-closed/80">{t("closed")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {isOpenEndComment(info.comment) && <p className="mt-3 text-xs text-wish">{t("openEnd")}</p>}
          <p className="mt-3 text-[11px] text-muted">{t("cityTime", { tz: zoneName(ctx.timezone, locale) })}</p>
          <Technical raw={info.raw} note={isOpenEndComment(info.comment) ? undefined : info.comment} />
        </>
      )}
    </section>
  );
}

/**
 * Ham OSM değeri ("Mo-Fr 09:00-18:00; Sa off") ve OSM'deki serbest notlar: kaynak veridir,
 * İngilizce kısaltmalar içerdiği için varsayılan olarak kapalı bir bölümde durur.
 */
function Technical({ raw, note }: { raw: string; note?: string }) {
  const t = useTranslations("hours");
  return (
    <details className="mt-2 text-[11px] text-muted">
      <summary className="-my-3.5 cursor-pointer select-none py-3.5 hover:text-white md:my-0 md:py-0">{t("technical")}</summary>
      <code className="mt-1.5 block break-words rounded bg-panel-2 px-2 py-1 text-[#c9cfd9]">{raw}</code>
      {note && <p className="mt-1.5">{t("osmNote", { note })}</p>}
    </details>
  );
}
