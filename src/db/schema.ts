import { sql } from "drizzle-orm";
import {
  bigint,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { TripSnapshot } from "@/lib/trip-types";

/** Sitede verilen oylar: oy veren (cihaz ya da "u:<kullanıcı>") başına yer başına tek oy */
export const ratings = pgTable(
  "ratings",
  {
    id: serial("id").primaryKey(),
    placeId: text("place_id").notNull(),
    deviceId: text("device_id").notNull(),
    score: smallint("score").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ratings_place_device").on(t.placeId, t.deviceId), index("ratings_place").on(t.placeId)],
);

/** Overpass, Wikipedia, Nominatim ve çeviri yanıtları için anahtar-değer önbelleği */
export const kvCache = pgTable("kv_cache", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  /** unix saniyesi */
  fetchedAt: bigint("fetched_at", { mode: "number" }).notNull(),
});

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name"),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_lower").on(sql`lower(${t.email})`)],
);

export const sessions = pgTable(
  "sessions",
  {
    /** token'ın sha256 özeti; token'ın kendisi yalnızca çerezde durur */
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

/** Kullanıcının "Gittim" / "Gitmek istiyorum" işaretleri (ülke ya da şehir) */
export const userPlaces = pgTable(
  "user_places",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"country" | "city">().notNull(),
    /** ülke için ISO kodu, şehir için şehir kimliği */
    ref: text("ref").notNull(),
    status: text("status").$type<"visited" | "wish">().notNull(),
    country: text("country").notNull(),
    name: text("name").notNull(),
    nameTr: text("name_tr"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.ref] })],
);

export const trips = pgTable(
  "trips",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trips_user").on(t.userId)],
);

export const tripItems = pgTable(
  "trip_items",
  {
    id: serial("id").primaryKey(),
    tripId: integer("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    placeId: text("place_id").notNull(),
    snapshot: jsonb("snapshot").$type<TripSnapshot>().notNull(),
    date: date("date", { mode: "string" }),
    startTime: time("start_time"),
    durationMin: integer("duration_min").notNull().default(60),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("trip_items_trip_place").on(t.tripId, t.placeId)],
);
