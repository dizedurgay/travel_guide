import { NextResponse } from "next/server";
import { searchNominatim } from "@/lib/nominatim";

/** Yerel listede olmayan küçük yerleşimler için Nominatim (OSM) araması */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  const lang = params.get("lang") === "en" ? "en" : "tr";
  if (q.length < 2) return NextResponse.json({ results: [] });
  try {
    return NextResponse.json({ results: await searchNominatim(q, lang) });
  } catch (err) {
    console.error("[geocode]", err);
    return NextResponse.json({ results: [], error: "geocoder unavailable" }, { status: 502 });
  }
}
