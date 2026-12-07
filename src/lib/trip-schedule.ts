/** Plan öğelerinin tarih/saat doğrulaması ve çakışma tespiti (saf, test edilir) */

export const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DURATION_MIN = 15;
export const DURATION_MAX = 720;

export function validDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

type Slot = { id: number; date: string | null; startTime: string | null; durationMin: number };

/** Aynı gün saatleri üst üste binen öğelerin kimlikleri */
export function overlappingIds(items: Slot[]): Set<number> {
  const out = new Set<number>();
  const byDate = new Map<string, Slot[]>();
  for (const it of items) {
    if (!it.date || !it.startTime) continue;
    const list = byDate.get(it.date) ?? [];
    list.push(it);
    byDate.set(it.date, list);
  }
  for (const list of byDate.values()) {
    list.sort((a, b) => toMinutes(a.startTime!) - toMinutes(b.startTime!));
    let latestEnd = -1;
    let latestId = -1;
    for (const it of list) {
      const s = toMinutes(it.startTime!);
      if (s < latestEnd) {
        out.add(it.id);
        out.add(latestId);
      }
      const e = s + it.durationMin;
      if (e > latestEnd) {
        latestEnd = e;
        latestId = it.id;
      }
    }
  }
  return out;
}

/** Öğeleri sıralar: tarihli olanlar tarih + saate göre, saatsizler günün sonunda */
export function sortSchedule<T extends Slot & { createdAt?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.date !== b.date) return (a.date ?? "9999") < (b.date ?? "9999") ? -1 : 1;
    const ta = a.startTime ? toMinutes(a.startTime) : 9999;
    const tb = b.startTime ? toMinutes(b.startTime) : 9999;
    return ta - tb || a.id - b.id;
  });
}
