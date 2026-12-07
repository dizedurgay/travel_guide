import type { Category, OsmType } from "./types";

/** Plana eklenen yerin, plan sayfası Overpass'a gitmesin diye saklanan kopyası */
export type TripSnapshot = {
  name: string;
  names: { tr?: string; en?: string };
  category: Category;
  kind: string;
  osmType: OsmType;
  osmId: number;
  lat: number;
  lng: number;
  openingHours?: string;
  country: string;
  timezone: string;
  city?: string;
  thumb?: string;
};

export type VisitCheck = "open" | "closed" | "partial" | "unknown";

export type TripItemView = {
  id: number;
  placeId: string;
  snapshot: TripSnapshot;
  date: string | null;
  startTime: string | null;
  durationMin: number;
  note: string | null;
  visit: VisitCheck | null;
  overlaps: boolean;
};

export type TripSummary = {
  id: number;
  name: string;
  itemCount: number;
  scheduledCount: number;
  firstDate: string | null;
  lastDate: string | null;
  cities: string[];
  updatedAt: string;
};

export type TripView = TripSummary & { items: TripItemView[] };
