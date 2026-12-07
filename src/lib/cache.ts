import "server-only";
import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { kvCache } from "@/db/schema";

export const DAY = 24 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);

const inflight = new Map<string, Promise<unknown>>();

/**
 * Veritabanındaki önbellekten okur; yoksa ya da süresi dolduysa fn() ile üretip yazar.
 * Aynı anahtar için eşzamanlı istekler tek bir dış çağrıya indirgenir.
 * fn hata verirse ve eski bir kayıt varsa eski kayıt döndürülür.
 */
export async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const db = await getDb();
  const row = await db.query.kvCache.findFirst({ where: (t, { eq }) => eq(t.key, key) });
  if (row && now() - row.fetchedAt < ttl) return JSON.parse(row.value) as T;

  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;

  const p = (async () => {
    try {
      const value = await fn();
      await setCache(key, value);
      return value;
    } catch (err) {
      if (row) return JSON.parse(row.value) as T;
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export type Peeked<T> = { value: T; fresh: boolean; ageSec: number };

/** Kaydı (süresi dolmuş olsa da) okur; maxStale'den eski kayıtlar yok sayılır */
export async function peek<T>(key: string, freshTtl: number, maxStale = Infinity): Promise<Peeked<T> | null> {
  const db = await getDb();
  const row = await db.query.kvCache.findFirst({ where: (t, { eq }) => eq(t.key, key) });
  if (!row) return null;
  const ageSec = now() - row.fetchedAt;
  if (ageSec > maxStale) return null;
  return { value: JSON.parse(row.value) as T, fresh: ageSec < freshTtl, ageSec };
}

/**
 * Aynı anahtar için tek bir üretimi çalıştırır ve sonucu yazar (eşzamanlı çağrılar aynı sözü paylaşır).
 * Arka plan tazelemeleri ve işler için.
 */
export function produce<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = (async () => {
    try {
      const value = await fn();
      await setCache(key, value);
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export function isProducing(key: string): boolean {
  return inflight.has(key);
}

/**
 * Stale-while-revalidate: taze kayıt varsa onu, süresi dolmuş (ama maxStale'den genç) kayıt varsa
 * onu hemen döndürür ve arkada tazeler; hiç kayıt yoksa üretimi bekler.
 */
export async function swr<T>(key: string, freshTtl: number, maxStale: number, fn: () => Promise<T>): Promise<T> {
  const hit = await peek<T>(key, freshTtl, maxStale);
  if (hit?.fresh) return hit.value;
  if (hit) {
    produce(key, fn).catch((err) => console.warn(`[cache] refresh ${key}:`, (err as Error).message));
    return hit.value;
  }
  return produce(key, fn);
}

export async function getCachedMany<T>(keys: string[], ttl: number): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  if (!keys.length) return out;
  const db = await getDb();
  for (let i = 0; i < keys.length; i += 500) {
    const rows = await db
      .select()
      .from(kvCache)
      .where(inArray(kvCache.key, keys.slice(i, i + 500)));
    for (const r of rows) {
      if (now() - r.fetchedAt < ttl) out.set(r.key, JSON.parse(r.value) as T);
    }
  }
  return out;
}

export async function setCache(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  const json = JSON.stringify(value);
  await db
    .insert(kvCache)
    .values({ key, value: json, fetchedAt: now() })
    .onConflictDoUpdate({
      target: kvCache.key,
      set: { value: json, fetchedAt: sql`excluded.fetched_at` },
    });
}

/** Birden fazla kaydı tek seferde yazar (ör. şehir listesindeki her yeri tekil önbelleğe) */
export async function setCacheMany(entries: [key: string, value: unknown][]): Promise<void> {
  if (!entries.length) return;
  const db = await getDb();
  const ts = now();
  for (let i = 0; i < entries.length; i += 200) {
    await db
      .insert(kvCache)
      .values(entries.slice(i, i + 200).map(([key, value]) => ({ key, value: JSON.stringify(value), fetchedAt: ts })))
      .onConflictDoUpdate({
        target: kvCache.key,
        set: { value: sql`excluded.value`, fetchedAt: sql`excluded.fetched_at` },
      });
  }
}
