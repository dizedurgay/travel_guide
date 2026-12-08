import { describe, expect, it } from "vitest";
import { DISMISS_DAYS, dismissalActive, isIos } from "@/lib/install";

const DAY = 24 * 60 * 60 * 1000;

describe("ana ekrana ekle bildirimi", () => {
  it("'Şimdi değil' 30 gün hatırlanır", () => {
    const now = Date.UTC(2026, 11, 8);
    expect(dismissalActive(null, now)).toBe(false);
    expect(dismissalActive("bozuk", now)).toBe(false);
    expect(dismissalActive(String(now - DAY), now)).toBe(true);
    expect(dismissalActive(String(now - (DISMISS_DAYS - 1) * DAY), now)).toBe(true);
    expect(dismissalActive(String(now - DISMISS_DAYS * DAY), now)).toBe(false);
  });

  it("iPhone ve iPad (Mac gibi görünen iPadOS dahil) tanınır, masaüstü ve Android tanınmaz", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 5)).toBe(true);
    expect(isIos("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 0)).toBe(false);
    expect(isIos("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", 5)).toBe(false);
    expect(isIos("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0", 0)).toBe(false);
  });
});
