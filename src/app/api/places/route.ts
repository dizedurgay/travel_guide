import { NextResponse } from "next/server";
import { getPlacesState, resolveCity } from "@/lib/places";
import { CATEGORIES, type Category } from "@/lib/types";

/**
 * 200: liste hazır (stale: true ise önbellekteki eski veri, arkada tazeleniyor)
 * 202: veri arka planda toplanıyor, istemci birkaç saniye sonra tekrar sormalı
 * 503: OSM sunucularından veri alınamadı; tekrar istek işi yeniden başlatır
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const cityId = params.get("cityId") ?? "";
  const category = params.get("category") as Category;
  const lang = params.get("lang") === "en" ? "en" : "tr";
  if (!CATEGORIES.includes(category)) {
    return NextResponse.json({ error: "invalid category" }, { status: 400 });
  }
  const city = await resolveCity(cityId, lang).catch(() => null);
  if (!city) return NextResponse.json({ error: "city not found" }, { status: 404 });

  const state = await getPlacesState(city, category);
  const status = state.status === "ready" ? 200 : state.status === "pending" ? 202 : 503;
  return NextResponse.json({ city, ...state }, { status, headers: { "Cache-Control": "no-store" } });
}
