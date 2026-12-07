/**
 * Dış servislerin kullanım kurallarına uymak için istek kapısı (saf, test edilir):
 * - kayan pencere: son `windowMs` içinde en fazla `max` istek başlar,
 * - eşzamanlılık: aynı anda en fazla `concurrency` istek,
 * - pause(): servis 429/503 dediğinde (Retry-After) tüm kuyruk bekler.
 */
export type GateOptions = {
  max: number;
  windowMs: number;
  concurrency: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export class RateGate {
  private starts: number[] = [];
  private active = 0;
  private pausedUntil = 0;
  private chain: Promise<void> = Promise.resolve();
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private waiters: (() => void)[] = [];

  constructor(private readonly opts: GateOptions) {
    this.now = opts.now ?? Date.now;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** Servis "yavaşla" dediğinde: bu süre boyunca yeni istek başlamaz */
  pause(ms: number) {
    this.pausedUntil = Math.max(this.pausedUntil, this.now() + ms);
  }

  /** Kuyruktaki istek sayısı dahil, şu an bekleyen ya da çalışan iş var mı */
  get busy() {
    return this.active > 0 || this.waiters.length > 0;
  }

  /** Sıradaki başlangıç anına kadar bekler (istekler geliş sırasıyla başlar) */
  private acquire(): Promise<void> {
    const turn = this.chain.then(async () => {
      for (;;) {
        const t = this.now();
        this.starts = this.starts.filter((s) => t - s < this.opts.windowMs);
        let wait = Math.max(0, this.pausedUntil - t);
        if (this.starts.length >= this.opts.max) wait = Math.max(wait, this.starts[0] + this.opts.windowMs - t);
        if (wait > 0) {
          await this.sleep(wait);
          continue;
        }
        if (this.active >= this.opts.concurrency) {
          await new Promise<void>((r) => this.waiters.push(r));
          continue;
        }
        this.starts.push(t);
        this.active++;
        return;
      }
    });
    this.chain = turn.catch(() => {});
    return turn;
  }

  private release() {
    this.active--;
    this.waiters.shift()?.();
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}

/** User-Agent içinde iletişim bilgisi (e-posta ya da web adresi) var mı */
export const hasContact = (ua: string) => /@|https?:\/\//.test(ua);

/**
 * Retry-After başlığını milisaniyeye çevirir (saniye ya da HTTP tarihi). Yoksa ya da bozuksa null.
 */
export function retryAfterMs(header: string | null, now = Date.now()): number | null {
  if (!header) return null;
  const s = Number(header);
  if (Number.isFinite(s) && s >= 0) return s * 1000;
  const d = Date.parse(header);
  return Number.isNaN(d) ? null : Math.max(0, d - now);
}
