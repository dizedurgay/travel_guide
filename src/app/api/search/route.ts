import { NextResponse } from "next/server";
import { searchCountries } from "@/lib/countries";
import { searchCities } from "@/lib/geonames";

/** Yerel listede hızlı otomatik tamamlama: önce ülkeler (en fazla 3), sonra şehirler */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").slice(0, 80);
  const lang = params.get("lang") === "en" ? "en" : "tr";
  return NextResponse.json({ countries: searchCountries(q, lang, 3), results: searchCities(q, 8) });
}
