import { NextResponse } from "next/server";
import { getSessionUser, sameOrigin, userVoterId } from "@/lib/auth";
import { ensureDeviceId, readDeviceId } from "@/lib/device";
import { deleteRating, myRating, ratingSummary, upsertRating } from "@/lib/ratings";

const PLACE_ID = /^(node|way|relation)\/\d+$/;

// Basit hız sınırı: cihaz başına dakikada en fazla 20 oy işlemi
const hits = new Map<string, number[]>();
function limited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) hits.clear();
  return recent.length > 20;
}

/** Oy veren kimlik: girişliyse hesap, değilse cihaz çerezi */
async function voterId(create: boolean): Promise<string | undefined> {
  const user = await getSessionUser();
  if (user) return userVoterId(user.id);
  return create ? ensureDeviceId() : readDeviceId();
}

export async function GET(req: Request) {
  const placeId = new URL(req.url).searchParams.get("placeId") ?? "";
  if (!PLACE_ID.test(placeId)) return NextResponse.json({ error: "invalid placeId" }, { status: 400 });
  const [summary, mine] = await Promise.all([ratingSummary(placeId), myRating(placeId, await voterId(false))]);
  return NextResponse.json({ summary, mine });
}

export async function POST(req: Request) {
  if (!(await sameOrigin())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let body: { placeId?: unknown; score?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const placeId = typeof body.placeId === "string" ? body.placeId : "";
  const score = Number(body.score);
  if (!PLACE_ID.test(placeId)) return NextResponse.json({ error: "invalid placeId" }, { status: 400 });
  if (!Number.isInteger(score) || score < 1 || score > 10) {
    return NextResponse.json({ error: "score must be an integer 1-10" }, { status: 400 });
  }
  const deviceId = (await voterId(true))!;
  if (limited(deviceId)) return NextResponse.json({ error: "rate limited" }, { status: 429 });
  await upsertRating(placeId, deviceId, score);
  return NextResponse.json({ summary: await ratingSummary(placeId), mine: score });
}

export async function DELETE(req: Request) {
  const placeId = new URL(req.url).searchParams.get("placeId") ?? "";
  if (!PLACE_ID.test(placeId)) return NextResponse.json({ error: "invalid placeId" }, { status: 400 });
  if (!(await sameOrigin())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const deviceId = await voterId(false);
  if (deviceId) {
    if (limited(deviceId)) return NextResponse.json({ error: "rate limited" }, { status: 429 });
    await deleteRating(placeId, deviceId);
  }
  return NextResponse.json({ summary: await ratingSummary(placeId), mine: null });
}
