/**
 * Overpass sunucularının sağlık kaydı ve deneme sırası. Saf fonksiyonlar (test edilebilir).
 */

export type EndpointStat = {
  lastOk?: number;
  lastFail?: number;
  /** Başarılı yanıtların üstel ortalama süresi (ms) */
  avgMs?: number;
  /** Art arda hata sayısı */
  fails?: number;
};
export type Health = Record<string, EndpointStat>;

/** Hata veren sunucu bu süre boyunca denenmez */
export const COOLDOWN_MS = 5 * 60_000;
/** Hiç denenmemiş sunucu için varsayılan beklenen süre */
const UNKNOWN_MS = 30_000;

export function isCooling(stat: EndpointStat | undefined, now: number): boolean {
  if (!stat?.lastFail) return false;
  const failedAfterOk = stat.lastFail > (stat.lastOk ?? 0);
  return failedAfterOk && now - stat.lastFail < COOLDOWN_MS;
}

/**
 * Deneme sırası: soğumada olan (son 5 dk'da hata veren) sunucular atlanır; hepsi soğumadaysa hepsi denenir.
 * Kalanlar beklenen yanıt süresine göre sıralanır: çalıştığı bilinen hızlı sunucu önce, bilinmeyenler sonra.
 */
export function orderEndpoints(endpoints: string[], health: Health, now: number): string[] {
  const usable = endpoints.filter((u) => !isCooling(health[u], now));
  const pool = usable.length ? usable : endpoints;
  const expected = (u: string) => {
    const s = health[u];
    if (!s?.lastOk) return UNKNOWN_MS + (s?.fails ?? 0) * 10_000;
    return (s.avgMs ?? UNKNOWN_MS) + (s.fails ?? 0) * 10_000;
  };
  // Array.prototype.sort kararlıdır: eşitlikte yapılandırmadaki sıra korunur
  return [...pool].sort((a, b) => expected(a) - expected(b));
}

export function recordResult(health: Health, url: string, ok: boolean, ms: number, now: number): Health {
  const prev = health[url] ?? {};
  const next: EndpointStat = ok
    ? {
        ...prev,
        lastOk: now,
        fails: 0,
        avgMs: prev.avgMs == null ? ms : Math.round(prev.avgMs * 0.5 + ms * 0.5),
      }
    : { ...prev, lastFail: now, fails: (prev.fails ?? 0) + 1 };
  return { ...health, [url]: next };
}
