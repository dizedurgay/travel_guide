import "server-only";
import { hasContact, RateGate, retryAfterMs } from "./rate-gate";

/** OSM ve Wikimedia kullanım politikaları tanımlayıcı bir User-Agent ister */
// .env.local'da satır boş bırakılırsa ("HTTP_USER_AGENT=") varsayılan kullanılır
export const USER_AGENT =
  process.env.HTTP_USER_AGENT?.trim() || "TravelGuide/0.1 (open-source travel guide demo; Next.js)";

/**
 * Servis başına istek kapıları (kullanım kurallarına uymak için):
 * - Wikimedia (2026 kuralları): iletişim bilgisi olmayan istemciye dakikada 10, iletişim bilgili
 *   User-Agent'a dakikada 200 istek; en fazla 3 eşzamanlı. Biraz pay bırakılır.
 * - Nominatim: saniyede en fazla 1 istek.
 */
const WIKIMEDIA = /(^|\.)(wikipedia|wikidata|wikimedia|mediawiki)\.org$/;
const g = globalThis as unknown as { __tgGates?: Map<string, RateGate>; __tgUaWarned?: boolean };

function gateFor(url: string): RateGate | null {
  const host = new URL(url).hostname;
  const name = WIKIMEDIA.test(host) ? "wikimedia" : host.startsWith("nominatim.") ? "nominatim" : null;
  if (!name) return null;
  const gates = (g.__tgGates ??= new Map());
  let gate = gates.get(name);
  if (!gate) {
    if (name === "wikimedia") {
      const contact = hasContact(USER_AGENT);
      if (!contact && !g.__tgUaWarned) {
        g.__tgUaWarned = true;
        console.warn(
          "[http] HTTP_USER_AGENT iletişim bilgisi (e-posta ya da web adresi) içermiyor: Wikimedia bu durumda " +
            "dakikada yalnızca 10 isteğe izin veriyor, Wiki puanları yavaş gelir. .env.local'a ekle (bkz. README).",
        );
      }
      gate = new RateGate({ max: contact ? 150 : 8, windowMs: 60_000, concurrency: 3 });
    } else {
      gate = new RateGate({ max: 1, windowMs: 1100, concurrency: 1 });
    }
    gates.set(name, gate);
  }
  return gate;
}

/**
 * JSON getirir. Wikimedia ve Nominatim istekleri kapıdan geçer; 429/503 yanıtında Retry-After kadar
 * (yoksa artan sürelerle) o servise giden tüm istekler bekletilir ve istek yeniden denenir.
 */
export async function fetchJson<T>(
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const { timeoutMs = 20_000, retries = 3, headers, ...rest } = init;
  const gate = gateFor(url);
  const once = () =>
    fetch(url, {
      ...rest,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  for (let attempt = 0; ; attempt++) {
    const res = gate ? await gate.run(once) : await once();
    if ((res.status === 429 || res.status === 503) && attempt < retries) {
      await res.body?.cancel().catch(() => {});
      const wait = Math.min(retryAfterMs(res.headers.get("retry-after")) ?? 5000 * 2 ** attempt, 60_000);
      if (gate) gate.pause(wait);
      else await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
      throw new Error(`HTTP ${res.status} for ${url.slice(0, 120)} — ${body}`);
    }
    return (await res.json()) as T;
  }
}

/** Basit eşzamanlılık sınırlayıcı */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}
