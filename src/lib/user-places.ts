import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { userPlaces } from "@/db/schema";
import { getCountry } from "./countries";
import { resolveCity } from "./places";
import type { MarkKind, MarkStatus, TravelMark } from "./travel-map";

export async function listMarks(userId: number): Promise<TravelMark[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(userPlaces)
    .where(eq(userPlaces.userId, userId))
    .orderBy(asc(userPlaces.createdAt));
  return rows.map((r) => ({
    kind: r.kind,
    ref: r.ref,
    status: r.status,
    country: r.country,
    name: r.name,
    nameTr: r.nameTr,
    lat: r.lat,
    lng: r.lng,
  }));
}

/**
 * İşaretler ya da durumunu değiştirir. Ad, ülke ve koordinat istemciden değil sunucudaki veriden gelir.
 * Bilinmeyen bir ülke/şehir için false döner.
 */
export async function setMark(userId: number, kind: MarkKind, ref: string, status: MarkStatus): Promise<boolean> {
  let row: { country: string; name: string; nameTr: string | null; lat: number; lng: number } | null = null;
  if (kind === "country") {
    const c = getCountry(ref);
    if (c) row = { country: c.iso, name: c.names.en, nameTr: c.names.tr, lat: c.lat, lng: c.lng };
  } else {
    const city = await resolveCity(ref, "tr").catch(() => null);
    if (city && city.country) {
      row = { country: city.country, name: city.name, nameTr: city.names?.tr ?? null, lat: city.lat, lng: city.lng };
    }
  }
  if (!row) return false;
  const db = await getDb();
  await db
    .insert(userPlaces)
    .values({ userId, kind, ref, status, ...row })
    .onConflictDoUpdate({ target: [userPlaces.userId, userPlaces.kind, userPlaces.ref], set: { status } });
  return true;
}

export async function removeMark(userId: number, kind: MarkKind, ref: string): Promise<void> {
  const db = await getDb();
  await db
    .delete(userPlaces)
    .where(and(eq(userPlaces.userId, userId), eq(userPlaces.kind, kind), eq(userPlaces.ref, ref)));
}
