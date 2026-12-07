import { describe, expect, it } from "vitest";
import { bayesian, mean, priorFor, wikiScore, wikiScoreFor, NEUTRAL } from "@/lib/scoring";

describe("wikiScore", () => {
  it("veri yoksa 0", () => {
    expect(wikiScore(0, 0)).toBe(0);
  });
  it("çok popüler yerler 9+ alır", () => {
    // ~Ayasofya: 60 günde ~300k görüntülenme, ~140 dil
    expect(wikiScore(300_000, 140)).toBeGreaterThanOrEqual(9);
  });
  it("küçük bir müze orta-alt seviyede kalır", () => {
    const s = wikiScore(1_200, 5);
    expect(s).toBeGreaterThan(3);
    expect(s).toBeLessThan(5);
  });
  it("10'u geçmez ve görüntülenmeyle artar", () => {
    expect(wikiScore(1e9, 1000)).toBe(10);
    expect(wikiScore(10_000, 20)).toBeGreaterThan(wikiScore(1_000, 20));
  });
});

describe("bayesian", () => {
  it("oy yoksa önsel puanı döndürür", () => {
    expect(bayesian(null, 0, 7.4)).toBe(7.4);
  });
  it("az oyda önsel puan ağır basar", () => {
    expect(bayesian(10, 1, 5)).toBeCloseTo(5.8, 5); // 1/6*10 + 5/6*5
  });
  it("çok oyda kullanıcı ortalamasına yaklaşır", () => {
    expect(bayesian(9, 995, 5)).toBeCloseTo(9, 1);
  });
});

describe("priorFor", () => {
  it("wiki skoru varsa onu kullanır", () => expect(priorFor(8, 6)).toBe(8));
  it("yoksa kategori ortalamasının altına düşer", () => expect(priorFor(null, 6)).toBe(4.5));
  it("çok düşük ortalamada 3'ün altına inmez", () => expect(priorFor(null, 1)).toBe(3));
  it("hiç veri yoksa nötr", () => expect(priorFor(null, null)).toBe(NEUTRAL));
});

describe("wikiScoreFor", () => {
  it("Wikipedia maddesi yoksa skor yok", () => {
    expect(wikiScoreFor({ pageviews: 0, sitelinks: 0 })).toBeNull();
  });
  it("yer olmayan kayıt (kişi) skor almaz", () => {
    expect(wikiScoreFor({ pageviews: 500_000, sitelinks: 120, isPlace: false })).toBeNull();
  });
  it("kayıt yoksa null", () => expect(wikiScoreFor(undefined)).toBeNull());
});

describe("mean", () => {
  it("az veride null döner", () => expect(mean([0])).toBeNull());
  it("yeterli veride ortalama", () => expect(mean([2, 4, 6, 8, 10])).toBe(6));
});
