import { describe, expect, it } from "vitest";
import { hasContact, RateGate, retryAfterMs } from "@/lib/rate-gate";

/** Sanal saat: sleep zamanı ileri alır, gerçekten beklemez */
function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms), at: () => t };
}

describe("RateGate", () => {
  it("pencere başına en fazla max istek başlatır", async () => {
    const c = clock();
    const gate = new RateGate({ max: 2, windowMs: 1000, concurrency: 5, now: c.now, sleep: c.sleep });
    const starts: number[] = [];
    await Promise.all([1, 2, 3, 4, 5].map(() => gate.run(async () => void starts.push(c.at()))));
    expect(starts).toEqual([0, 0, 1000, 1000, 2000]);
  });

  it("eşzamanlı istek sayısını sınırlar", async () => {
    const c = clock();
    const gate = new RateGate({ max: 100, windowMs: 1000, concurrency: 2, now: c.now, sleep: c.sleep });
    let active = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 6 }, () =>
        gate.run(async () => {
          active++;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 5));
          active--;
        }),
      ),
    );
    expect(peak).toBe(2);
  });

  it("pause() boyunca yeni istek başlamaz", async () => {
    const c = clock();
    const gate = new RateGate({ max: 100, windowMs: 1000, concurrency: 5, now: c.now, sleep: c.sleep });
    await gate.run(async () => {});
    gate.pause(5000);
    let startedAt = -1;
    await gate.run(async () => void (startedAt = c.at()));
    expect(startedAt).toBe(5000);
  });

  it("hata veren iş kuyruğu kilitlemez", async () => {
    const gate = new RateGate({ max: 10, windowMs: 1000, concurrency: 1 });
    await expect(gate.run(async () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await expect(gate.run(async () => 42)).resolves.toBe(42);
  });
});

describe("yardımcılar", () => {
  it("User-Agent'ta iletişim bilgisi", () => {
    expect(hasContact("TravelGuide/0.1 (open-source travel guide demo; Next.js)")).toBe(false);
    expect(hasContact("TravelGuide/1.0 (https://ornek.com)")).toBe(true);
    expect(hasContact("TravelGuide/1.0 (ad@ornek.com)")).toBe(true);
  });
  it("Retry-After: saniye ya da tarih", () => {
    expect(retryAfterMs("7")).toBe(7000);
    expect(retryAfterMs(new Date(10_000).toUTCString(), 4000)).toBe(6000);
    expect(retryAfterMs(null)).toBeNull();
    expect(retryAfterMs("yarın")).toBeNull();
  });
});
