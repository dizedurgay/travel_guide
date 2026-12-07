import { NextResponse } from "next/server";
import { getCountry } from "@/lib/countries";
import { citiesByCountry } from "@/lib/geonames";

export async function GET(req: Request) {
  const country = new URL(req.url).searchParams.get("country")?.toUpperCase() ?? "";
  if (!/^[A-Z]{2}$/.test(country)) {
    return NextResponse.json({ error: "country must be an ISO 3166-1 alpha-2 code" }, { status: 400 });
  }
  return NextResponse.json(
    // country: ad ve merkez noktası; haritada poligonu olmayan küçük ülkeler için de kullanılır
    { country: getCountry(country), cities: citiesByCountry(country, 30) },
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
