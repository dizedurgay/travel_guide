import { describe, expect, it } from "vitest";
import { COOLDOWN_MS, orderEndpoints, recordResult, type Health } from "@/lib/endpoint-health";

const A = "https://a", B = "https://b", C = "https://c";
const NOW = 1_000_000_000;

describe("Overpass sunucu sırası", () => {
  it("kayıt yoksa yapılandırma sırası korunur", () => {
    expect(orderEndpoints([A, B, C], {}, NOW)).toEqual([A, B, C]);
  });
  it("son 5 dakikada hata veren sunucu atlanır", () => {
    const h = recordResult({}, A, false, 500, NOW - 60_000);
    expect(orderEndpoints([A, B, C], h, NOW)).toEqual([B, C]);
  });
  it("soğuma süresi bitince tekrar denenir (sona doğru)", () => {
    const h = recordResult({}, A, false, 500, NOW - COOLDOWN_MS - 1);
    expect(orderEndpoints([A, B, C], h, NOW)).toEqual([B, C, A]);
  });
  it("çalıştığı bilinen sunucu öne geçer", () => {
    const h = recordResult({}, C, true, 4000, NOW - 10_000);
    expect(orderEndpoints([A, B, C], h, NOW)[0]).toBe(C);
  });
  it("hepsi soğumadaysa hepsi denenir", () => {
    let h: Health = {};
    for (const u of [A, B, C]) h = recordResult(h, u, false, 100, NOW - 1000);
    expect(orderEndpoints([A, B, C], h, NOW).sort()).toEqual([A, B, C]);
  });
  it("hatadan sonra başarı soğumayı kaldırır", () => {
    let h = recordResult({}, A, false, 100, NOW - 2000);
    h = recordResult(h, A, true, 3000, NOW - 1000);
    expect(orderEndpoints([A, B], h, NOW)[0]).toBe(A);
  });
});
