import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { ratings } from "@/db/schema";
import type { RatingSummary } from "./types";

export async function ratingSummaries(placeIds: string[]): Promise<Map<string, RatingSummary>> {
  const out = new Map<string, RatingSummary>();
  if (!placeIds.length) return out;
  const db = await getDb();
  for (let i = 0; i < placeIds.length; i += 500) {
    const rows = await db
      .select({
        placeId: ratings.placeId,
        avg: sql<number>`avg(${ratings.score})`,
        count: sql<number>`count(*)`,
      })
      .from(ratings)
      .where(inArray(ratings.placeId, placeIds.slice(i, i + 500)))
      .groupBy(ratings.placeId);
    for (const r of rows) out.set(r.placeId, { avg: Math.round(Number(r.avg) * 10) / 10, count: Number(r.count) });
  }
  return out;
}

export async function ratingSummary(placeId: string): Promise<RatingSummary> {
  return (await ratingSummaries([placeId])).get(placeId) ?? { avg: null, count: 0 };
}

export async function myRating(placeId: string, deviceId: string | undefined): Promise<number | null> {
  if (!deviceId) return null;
  const db = await getDb();
  const row = await db
    .select({ score: ratings.score })
    .from(ratings)
    .where(and(eq(ratings.placeId, placeId), eq(ratings.deviceId, deviceId)))
    .limit(1);
  return row[0]?.score ?? null;
}

/** Oy veren (cihaz ya da "u:<kullanıcı>") başına tek oy: aynı cihaz tekrar oy verirse eski oy güncellenir */
export async function upsertRating(placeId: string, deviceId: string, score: number): Promise<void> {
  const db = await getDb();
  await db
    .insert(ratings)
    .values({ placeId, deviceId, score })
    .onConflictDoUpdate({
      target: [ratings.placeId, ratings.deviceId],
      set: { score, updatedAt: sql`now()` },
    });
}

export async function deleteRating(placeId: string, deviceId: string): Promise<void> {
  const db = await getDb();
  await db.delete(ratings).where(and(eq(ratings.placeId, placeId), eq(ratings.deviceId, deviceId)));
}
