/**
 * OSM opening_hours değerlerini şehrin saat dilimine göre yorumlar.
 * Hem sunucuda hem tarayıcıda çalışır.
 */
import opening_hours from "opening_hours";
import type { VisitCheck } from "./trip-types";

export type DayHours = {
  /** 0 = Pazartesi ... 6 = Pazar */
  weekday: number;
  ranges: { from: string; to: string }[];
  allDay: boolean;
  isToday: boolean;
};

export type HoursInfo =
  | { status: "none" }
  | { status: "invalid"; raw: string }
  | {
      status: "ok";
      raw: string;
      open: boolean;
      unknown: boolean;
      alwaysOpen: boolean;
      /** Bir sonraki açılış/kapanış saati ("HH:MM") */
      nextChange: string | null;
      /** Bir sonraki değişimin kaç gün sonra olduğu (0 = bugün) */
      nextChangeInDays: number | null;
      comment?: string;
      week: DayHours[];
    };

export type HoursContext = { lat: number; lng: number; country?: string; timezone: string };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Verilen saat dilimindeki "duvar saati"ni, yerel saat dilimindeymiş gibi bir Date olarak döndürür.
 * opening_hours kütüphanesi yerel saat alanlarıyla çalıştığı için bu dönüşüm gerekir.
 */
export function wallClock(timezone: string, at: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
}

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);

/**
 * Resmi/okul tatili (PH/SH) kurallarını çıkarır. opening_hours kütüphanesinde bazı ülkelerin
 * (ör. Türkiye) tatil takvimi tanımlı değil; bu durumda tüm değer hata verir. Tatil kurallarını
 * atıp normal haftalık saatleri göstermek, hiç göstermemekten iyidir.
 *   "Tu-Fr 07:00-17:00; Mo,PH off"  →  "Tu-Fr 07:00-17:00; Mo off"
 */
export function stripHolidays(value: string): string {
  return value
    .split(";")
    .map((r) => r.trim().replace(/\b(PH|SH)\s*,\s*/g, "").replace(/\s*,\s*(PH|SH)\b/g, ""))
    .filter((r) => r && !/^(PH|SH)\b/.test(r))
    .join("; ");
}

/** Kütüphane hata fırlatmadan önce konsola da yazıyor; denemeler sırasında bu gürültüyü bastır */
function quietly<T>(fn: () => T): T {
  const orig = console.error;
  console.error = () => {};
  try {
    return fn();
  } finally {
    console.error = orig;
  }
}

function build(raw: string, ctx: HoursContext): opening_hours | null {
  const nominatim = {
    lat: String(ctx.lat),
    lon: String(ctx.lng),
    address: { country_code: (ctx.country ?? "").toLowerCase(), state: "" },
  };
  const stripped = stripHolidays(raw);
  const attempts: [string, typeof nominatim | null][] = [
    [raw, nominatim],
    [stripped, nominatim],
    [stripped, null],
  ];
  for (const [value, nom] of attempts) {
    if (!value) continue;
    try {
      return quietly(() => new opening_hours(value, nom, 0));
    } catch {
      // bir sonraki denemeye geç
    }
  }
  return null;
}

/** Gece yarısını geçen aralıklar (ör. 22:00–02:00) en fazla bu kadar saat sonraya kadar önceki güne yazılır */
const OVERNIGHT_LIMIT = 8 * HOUR;

export function weekTable(oh: opening_hours, now: Date): DayHours[] {
  const monday = addDays(startOfDay(now), -((now.getDay() + 6) % 7));
  const intervals = oh.getOpenIntervals(addDays(monday, -1), addDays(monday, 8));
  const days: DayHours[] = [];
  for (let i = 0; i < 7; i++) {
    const dayStart = addDays(monday, i);
    const dayEnd = addDays(monday, i + 1);
    const ranges: { from: string; to: string }[] = [];
    let allDay = false;
    for (const [s, e] of intervals) {
      if (s >= dayEnd || e <= dayStart) continue;
      if (s < dayStart) {
        // Önceki günden taşan kısa aralık o güne aittir, burada gösterilmez
        const startedYesterday = s >= addDays(dayStart, -1);
        if (startedYesterday && e.getTime() - dayStart.getTime() <= OVERNIGHT_LIMIT) continue;
        if (e >= dayEnd) {
          allDay = true;
          continue;
        }
        ranges.push({ from: "00:00", to: hhmm(e) });
        continue;
      }
      const overnight = e > dayEnd && e.getTime() - dayEnd.getTime() <= OVERNIGHT_LIMIT;
      if (s.getTime() === dayStart.getTime() && e >= dayEnd && !overnight) {
        allDay = true;
        continue;
      }
      ranges.push({ from: hhmm(s), to: e >= dayEnd && !overnight ? "24:00" : hhmm(e) });
    }
    days.push({ weekday: i, ranges: allDay ? [] : ranges, allDay, isToday: dayDiff(dayStart, now) === 0 });
  }
  return days;
}

/**
 * Planlanan bir ziyaret (yerin kendi saatiyle tarih + başlangıç saati + süre) açık saatlere denk geliyor mu?
 * "partial": ziyaretin bir kısmında kapalı. Açık uçlu ("12:00+") ya da bilinmeyen saatlerde "unknown".
 */
export function checkVisit(
  raw: string | undefined,
  ctx: Omit<HoursContext, "timezone">,
  date: string,
  time: string,
  durationMin: number,
): VisitCheck {
  if (!raw) return "unknown";
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})/.exec(time);
  if (!dm || !tm) return "unknown";
  const oh = build(raw, { ...ctx, timezone: "UTC" });
  if (!oh) return "unknown";
  // Kullanıcının girdiği saat zaten yerin duvar saati: kütüphanenin beklediği yerel alanlara yaz
  const start = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]));
  const end = new Date(start.getTime() + Math.max(1, durationMin) * 60_000);
  try {
    let covered = 0;
    let unknown = false;
    for (const [s, e, isUnknown] of oh.getOpenIntervals(start, end)) {
      if (isUnknown) {
        unknown = true;
        continue;
      }
      covered += Math.min(e.getTime(), end.getTime()) - Math.max(s.getTime(), start.getTime());
    }
    const total = end.getTime() - start.getTime();
    if (covered >= total - 60_000) return "open";
    if (unknown) return "unknown";
    return covered <= 0 ? "closed" : "partial";
  } catch {
    return "unknown";
  }
}

/** Kütüphanenin kendi ürettiği İngilizce açık uçlu saat notu ("Specified as open end…") */
export function isOpenEndComment(comment: string | undefined): boolean {
  return !!comment && /^Specified as open end/i.test(comment);
}

export function evaluateHours(raw: string | undefined, ctx: HoursContext, at: Date = new Date()): HoursInfo {
  if (!raw) return { status: "none" };
  const oh = build(raw, ctx);
  if (!oh) return { status: "invalid", raw };
  try {
    const now = wallClock(ctx.timezone, at);
    const open = oh.getState(now);
    const next = oh.getNextChange(now, addDays(now, 8));
    return {
      status: "ok",
      raw,
      open,
      unknown: oh.getUnknown(now),
      alwaysOpen: open && !next,
      nextChange: next ? hhmm(next) : null,
      nextChangeInDays: next ? dayDiff(now, next) : null,
      comment: oh.getComment(now),
      week: weekTable(oh, now),
    };
  } catch {
    return { status: "invalid", raw };
  }
}
