import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { tripItems, trips } from "@/db/schema";
import { metroCity } from "./geonames";
import { checkVisit } from "./hours";
import { fetchPlace } from "./overpass";
import { withWikiNames } from "./places";
import { overlappingIds, sortSchedule } from "./trip-schedule";
import { cachedWikiInfos, thumbAt } from "./wiki";
import type { TripItemView, TripSnapshot, TripSummary, TripView } from "./trip-types";
import type { OsmType } from "./types";

export const TRIP_NAME_MAX = 80;
export const MAX_TRIPS = 50;
export const MAX_ITEMS = 200;

type ItemRow = typeof tripItems.$inferSelect;

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

function toView(rows: ItemRow[]): TripItemView[] {
  const slots = rows.map((r) => ({ id: r.id, date: r.date, startTime: hhmm(r.startTime), durationMin: r.durationMin }));
  const overlaps = overlappingIds(slots);
  return sortSchedule(
    rows.map((r) => {
      const startTime = hhmm(r.startTime);
      const s = r.snapshot;
      return {
        id: r.id,
        placeId: r.placeId,
        snapshot: s,
        date: r.date,
        startTime,
        durationMin: r.durationMin,
        note: r.note,
        visit:
          r.date && startTime
            ? checkVisit(s.openingHours, { lat: s.lat, lng: s.lng, country: s.country }, r.date, startTime, r.durationMin)
            : null,
        overlaps: overlaps.has(r.id),
      } satisfies TripItemView;
    }),
  );
}

function summarize(trip: typeof trips.$inferSelect, items: { date: string | null; startTime: string | null; snapshot: TripSnapshot }[]): TripSummary {
  const dates = items.map((i) => i.date).filter((d): d is string => !!d).sort();
  return {
    id: trip.id,
    name: trip.name,
    itemCount: items.length,
    scheduledCount: items.filter((i) => i.date && i.startTime).length,
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
    cities: [...new Set(items.map((i) => i.snapshot.city).filter((c): c is string => !!c))],
    updatedAt: trip.updatedAt.toISOString(),
  };
}

export async function listTrips(userId: number): Promise<TripSummary[]> {
  const db = await getDb();
  const ts = await db.select().from(trips).where(eq(trips.userId, userId)).orderBy(desc(trips.updatedAt));
  if (!ts.length) return [];
  const items = await db
    .select({ tripId: tripItems.tripId, date: tripItems.date, startTime: tripItems.startTime, snapshot: tripItems.snapshot })
    .from(tripItems)
    .where(inArray(tripItems.tripId, ts.map((t) => t.id)));
  return ts.map((t) => summarize(t, items.filter((i) => i.tripId === t.id)));
}

/** Kullanıcının planlarının hangilerinde bu yer var (Plana ekle menüsü için) */
export async function tripsContaining(userId: number, placeId: string): Promise<number[]> {
  const db = await getDb();
  const rows = await db
    .select({ id: trips.id })
    .from(tripItems)
    .innerJoin(trips, eq(trips.id, tripItems.tripId))
    .where(and(eq(trips.userId, userId), eq(tripItems.placeId, placeId)));
  return rows.map((r) => r.id);
}

export async function tripCounts(userId: number): Promise<{ trips: number; items: number }> {
  const db = await getDb();
  const [t] = await db.select({ n: count() }).from(trips).where(eq(trips.userId, userId));
  const [i] = await db
    .select({ n: count() })
    .from(tripItems)
    .innerJoin(trips, eq(trips.id, tripItems.tripId))
    .where(eq(trips.userId, userId));
  return { trips: Number(t?.n ?? 0), items: Number(i?.n ?? 0) };
}

async function ownedTrip(userId: number, tripId: number) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(trips)
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getTrip(userId: number, tripId: number): Promise<TripView | null> {
  const trip = await ownedTrip(userId, tripId);
  if (!trip) return null;
  const db = await getDb();
  const rows = await db.select().from(tripItems).where(eq(tripItems.tripId, tripId));
  const items = toView(rows);
  return { ...summarize(trip, items), items };
}

export async function createTrip(userId: number, name: string): Promise<TripSummary | "limit"> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(trips).where(eq(trips.userId, userId));
  if (Number(n) >= MAX_TRIPS) return "limit";
  const [trip] = await db.insert(trips).values({ userId, name: name.slice(0, TRIP_NAME_MAX) }).returning();
  return summarize(trip, []);
}

export async function renameTrip(userId: number, tripId: number, name: string): Promise<boolean> {
  const db = await getDb();
  const res = await db
    .update(trips)
    .set({ name: name.slice(0, TRIP_NAME_MAX), updatedAt: new Date() })
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
    .returning({ id: trips.id });
  return res.length > 0;
}

export async function deleteTrip(userId: number, tripId: number): Promise<boolean> {
  const db = await getDb();
  const res = await db
    .delete(trips)
    .where(and(eq(trips.id, tripId), eq(trips.userId, userId)))
    .returning({ id: trips.id });
  return res.length > 0;
}

const touch = async (tripId: number) => {
  const db = await getDb();
  await db.update(trips).set({ updatedAt: new Date() }).where(eq(trips.id, tripId));
};

/** Yerin plan sayfasında gösterilecek kopyası; veriler sunucudaki önbellekten/Overpass'tan gelir */
async function buildSnapshot(placeId: string): Promise<TripSnapshot | null> {
  const m = /^(node|way|relation)\/(\d+)$/.exec(placeId);
  if (!m) return null;
  const place = await fetchPlace(m[1] as OsmType, Number(m[2]));
  if (!place) return null;
  const city = metroCity(place.lat, place.lng);
  const wiki = place.wikidata ? (await cachedWikiInfos([place.wikidata])).get(place.wikidata) : undefined;
  return {
    name: place.name,
    names: withWikiNames(place.names, wiki),
    category: place.category,
    kind: place.kind,
    osmType: place.osmType,
    osmId: place.osmId,
    lat: place.lat,
    lng: place.lng,
    openingHours: place.openingHours,
    country: city.country,
    timezone: city.timezone,
    city: city.names?.tr ?? city.name,
    thumb: thumbAt(wiki?.thumb, 250),
  };
}

export type AddResult = "ok" | "exists" | "not_found" | "place_not_found" | "limit";

export async function addItem(userId: number, tripId: number, placeId: string): Promise<AddResult> {
  const trip = await ownedTrip(userId, tripId);
  if (!trip) return "not_found";
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(tripItems).where(eq(tripItems.tripId, tripId));
  if (Number(n) >= MAX_ITEMS) return "limit";
  const snapshot = await buildSnapshot(placeId);
  if (!snapshot) return "place_not_found";
  const res = await db
    .insert(tripItems)
    .values({ tripId, placeId, snapshot })
    .onConflictDoNothing()
    .returning({ id: tripItems.id });
  if (!res.length) return "exists";
  await touch(tripId);
  return "ok";
}

export async function removePlace(userId: number, tripId: number, placeId: string): Promise<boolean> {
  const trip = await ownedTrip(userId, tripId);
  if (!trip) return false;
  const db = await getDb();
  await db.delete(tripItems).where(and(eq(tripItems.tripId, tripId), eq(tripItems.placeId, placeId)));
  await touch(tripId);
  return true;
}

export type ItemPatch = { date?: string | null; startTime?: string | null; durationMin?: number; note?: string | null };

export async function updateItem(userId: number, tripId: number, itemId: number, patch: ItemPatch): Promise<boolean> {
  const trip = await ownedTrip(userId, tripId);
  if (!trip) return false;
  const db = await getDb();
  const set: Partial<typeof tripItems.$inferInsert> = {};
  if (patch.date !== undefined) set.date = patch.date;
  if (patch.startTime !== undefined) set.startTime = patch.startTime;
  if (patch.durationMin !== undefined) set.durationMin = patch.durationMin;
  if (patch.note !== undefined) set.note = patch.note;
  if (!Object.keys(set).length) return true;
  const res = await db
    .update(tripItems)
    .set(set)
    .where(and(eq(tripItems.id, itemId), eq(tripItems.tripId, tripId)))
    .returning({ id: tripItems.id });
  if (res.length) await touch(tripId);
  return res.length > 0;
}

export async function deleteItem(userId: number, tripId: number, itemId: number): Promise<boolean> {
  const trip = await ownedTrip(userId, tripId);
  if (!trip) return false;
  const db = await getDb();
  const res = await db
    .delete(tripItems)
    .where(and(eq(tripItems.id, itemId), eq(tripItems.tripId, tripId)))
    .returning({ id: tripItems.id });
  if (res.length) await touch(tripId);
  return res.length > 0;
}
