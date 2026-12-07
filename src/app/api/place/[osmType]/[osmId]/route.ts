import { NextResponse } from "next/server";
import { getPlaceDetail } from "@/lib/place-detail";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ osmType: string; osmId: string }> },
) {
  const { osmType, osmId } = await params;
  const lang = new URL(req.url).searchParams.get("lang") === "en" ? "en" : "tr";
  const detail = await getPlaceDetail(osmType, osmId, lang);
  if (!detail) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(detail);
}
