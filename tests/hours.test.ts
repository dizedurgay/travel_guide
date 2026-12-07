import { describe, expect, it } from "vitest";
import { evaluateHours, stripHolidays, wallClock } from "@/lib/hours";

const ist = { lat: 41.01, lng: 28.97, country: "TR", timezone: "Europe/Istanbul" };
// 2 Aralık 2026 Çarşamba, 12:00 UTC = 15:00 İstanbul
const WED_15 = new Date(Date.UTC(2026, 11, 2, 12, 0));
// 2 Aralık 2026 Çarşamba, 21:30 UTC = 3 Aralık Perşembe 00:30 İstanbul
const THU_0030 = new Date(Date.UTC(2026, 11, 2, 21, 30));

describe("wallClock", () => {
  it("şehrin saat dilimine çevirir", () => {
    const d = wallClock("Europe/Istanbul", WED_15);
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2, 15, 0]);
    const ny = wallClock("America/New_York", WED_15);
    expect(ny.getHours()).toBe(7);
  });
});

describe("evaluateHours", () => {
  it("etiket yoksa none", () => {
    expect(evaluateHours(undefined, ist).status).toBe("none");
  });

  it("geçersiz değer invalid", () => {
    expect(evaluateHours("blah blah 99", ist).status).toBe("invalid");
  });

  it("hafta içi / hafta sonu tablosu ve anlık durum", () => {
    const r = evaluateHours("Mo-Fr 08:00-22:00; Sa,Su 10:00-24:00", ist, WED_15);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.open).toBe(true);
    expect(r.nextChange).toBe("22:00");
    expect(r.nextChangeInDays).toBe(0);
    expect(r.week[0].ranges).toEqual([{ from: "08:00", to: "22:00" }]);
    expect(r.week[5].ranges).toEqual([{ from: "10:00", to: "24:00" }]);
    expect(r.week[2].isToday).toBe(true);
  });

  it("24/7", () => {
    const r = evaluateHours("24/7", ist, WED_15);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.open).toBe(true);
    expect(r.alwaysOpen).toBe(true);
    expect(r.week.every((d) => d.allDay)).toBe(true);
  });

  it("gece yarısını geçen saatler önceki güne yazılır", () => {
    const r = evaluateHours("Mo-Su 18:00-02:00", ist, THU_0030);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.open).toBe(true); // Perşembe 00:30, Çarşamba akşamından açık
    expect(r.nextChange).toBe("02:00");
    for (const d of r.week) expect(d.ranges).toEqual([{ from: "18:00", to: "02:00" }]);
  });

  it("kapalı günler boş görünür ve sonraki açılışı verir", () => {
    const r = evaluateHours("Th-Su 09:00-17:00", ist, WED_15);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.open).toBe(false);
    expect(r.nextChange).toBe("09:00");
    expect(r.nextChangeInDays).toBe(1);
    expect(r.week[2].ranges).toEqual([]);
    expect(r.week[3].ranges).toEqual([{ from: "09:00", to: "17:00" }]);
  });

  it("öğle arası olan çoklu aralıklar", () => {
    const r = evaluateHours("Mo-Fr 09:00-12:00,13:00-18:00", ist, WED_15);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.week[0].ranges).toHaveLength(2);
  });
});

describe("tatil kuralları (PH)", () => {
  it("stripHolidays PH/SH kurallarını çıkarır", () => {
    expect(stripHolidays("Tu-Fr 07:00-17:00; Sa-Su 07:00-18:00; Mo,PH off")).toBe(
      "Tu-Fr 07:00-17:00; Sa-Su 07:00-18:00; Mo off",
    );
    expect(stripHolidays("Mo-Su,PH 08:00-22:00")).toBe("Mo-Su 08:00-22:00");
    expect(stripHolidays("Mo-Fr 09:00-18:00; PH off")).toBe("Mo-Fr 09:00-18:00");
  });

  it("tatil takvimi olmayan ülkede (TR) saatler yine de gösterilir", () => {
    const r = evaluateHours("Tu-Fr 07:00-17:00; Sa-Su 07:00-18:00; Mo,PH off", ist, WED_15);
    if (r.status !== "ok") throw new Error(r.status);
    expect(r.open).toBe(true);
    expect(r.week[0].ranges).toEqual([]); // Pazartesi kapalı
    expect(r.week[2].ranges).toEqual([{ from: "07:00", to: "17:00" }]);
  });

  it("tatil takvimi olan ülkede (DE) PH kuralı korunur", () => {
    const berlin = { lat: 52.52, lng: 13.4, country: "DE", timezone: "Europe/Berlin" };
    const r = evaluateHours("Mo-Fr 09:00-18:00; PH off", berlin, WED_15);
    expect(r.status).toBe("ok");
  });
});
