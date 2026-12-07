import { describe, expect, it } from "vitest";
import { checkVisit } from "@/lib/hours";
import { overlappingIds, sortSchedule, validDate } from "@/lib/trip-schedule";

const ctx = { lat: 41.01, lng: 28.97, country: "TR" };
// 7 Aralık 2026 Pazartesi
describe("checkVisit", () => {
  it("açık saatte ziyaret: open", () => {
    expect(checkVisit("Mo-Su 10:00-22:00", ctx, "2026-12-07", "12:00", 90)).toBe("open");
  });
  it("kapalı saatte: closed", () => {
    expect(checkVisit("Mo-Su 10:00-22:00", ctx, "2026-12-07", "03:00", 60)).toBe("closed");
    expect(checkVisit("Tu-Su 09:00-17:00; Mo off", ctx, "2026-12-07", "12:00", 60)).toBe("closed");
  });
  it("kapanışa taşan ziyaret: partial", () => {
    expect(checkVisit("Mo-Su 10:00-22:00", ctx, "2026-12-07", "21:30", 60)).toBe("partial");
  });
  it("gece yarısını geçen açık saatler", () => {
    expect(checkVisit("Mo-Su 18:00-02:00", ctx, "2026-12-07", "23:30", 120)).toBe("open");
  });
  it("açık uçlu, bozuk ya da boş değer: unknown", () => {
    expect(checkVisit("Mo-Su 12:00+", ctx, "2026-12-07", "15:00", 60)).toBe("unknown");
    expect(checkVisit("bazen açık", ctx, "2026-12-07", "15:00", 60)).toBe("unknown");
    expect(checkVisit(undefined, ctx, "2026-12-07", "15:00", 60)).toBe("unknown");
  });
  it("Türkiye'de PH kuralı olan değer de değerlendirilir", () => {
    expect(checkVisit("Tu-Fr 07:00-17:00; Mo,PH off", ctx, "2026-12-08", "08:00", 60)).toBe("open");
  });
});

describe("overlappingIds", () => {
  it("aynı gün üst üste binenleri bulur, ardışıkları bulmaz", () => {
    const ids = overlappingIds([
      { id: 1, date: "2026-12-07", startTime: "10:00", durationMin: 90 },
      { id: 2, date: "2026-12-07", startTime: "11:00", durationMin: 60 },
      { id: 3, date: "2026-12-07", startTime: "12:00", durationMin: 60 },
      { id: 4, date: "2026-12-08", startTime: "10:30", durationMin: 60 },
      { id: 5, date: null, startTime: null, durationMin: 60 },
    ]);
    expect([...ids].sort()).toEqual([1, 2]);
  });
  it("uzun bir ziyaret sonraki birkaçıyla çakışır", () => {
    const ids = overlappingIds([
      { id: 1, date: "2026-12-07", startTime: "09:00", durationMin: 240 },
      { id: 2, date: "2026-12-07", startTime: "10:00", durationMin: 30 },
      { id: 3, date: "2026-12-07", startTime: "11:00", durationMin: 30 },
    ]);
    expect([...ids].sort()).toEqual([1, 2, 3]);
  });
});

describe("sortSchedule / validDate", () => {
  it("tarih, sonra saat; saatsizler günün sonunda, tarihsizler en sonda", () => {
    const s = sortSchedule([
      { id: 1, date: null, startTime: null, durationMin: 60 },
      { id: 2, date: "2026-12-08", startTime: "09:00", durationMin: 60 },
      { id: 3, date: "2026-12-07", startTime: null, durationMin: 60 },
      { id: 4, date: "2026-12-07", startTime: "14:00", durationMin: 60 },
    ]);
    expect(s.map((x) => x.id)).toEqual([4, 3, 2, 1]);
  });
  it("geçersiz takvim günlerini reddeder", () => {
    expect(validDate("2026-02-28")).toBe(true);
    expect(validDate("2026-02-30")).toBe(false);
    expect(validDate("2026-13-01")).toBe(false);
    expect(validDate("26-01-01")).toBe(false);
  });
});
