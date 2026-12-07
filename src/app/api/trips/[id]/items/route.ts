import { json, readJson, withUser } from "@/lib/api";
import { createLimiter } from "@/lib/rate-limit";
import { addItem, removePlace } from "@/lib/trips";

type Ctx = { params: Promise<{ id: string }> };
const PLACE_ID = /^(node|way|relation)\/\d+$/;
const limited = createLimiter(60, 60_000);

/** Yeri plana ekler: { placeId } */
export const POST = withUser(async (user, req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const body = await readJson<{ placeId: string }>(req);
  const placeId = typeof body?.placeId === "string" ? body.placeId : "";
  if (!/^\d{1,9}$/.test(id) || !PLACE_ID.test(placeId)) return json({ error: "invalid" }, 400);
  if (limited(String(user.id))) return json({ error: "rate_limited" }, 429);
  const result = await addItem(user.id, Number(id), placeId);
  const status = { ok: 201, exists: 200, not_found: 404, place_not_found: 404, limit: 409 }[result];
  return json({ result }, status);
});

/** Yeri plandan çıkarır: ?placeId= */
export const DELETE = withUser(async (user, req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const placeId = new URL(req.url).searchParams.get("placeId") ?? "";
  if (!/^\d{1,9}$/.test(id) || !PLACE_ID.test(placeId)) return json({ error: "invalid" }, 400);
  return (await removePlace(user.id, Number(id), placeId)) ? json({ ok: true }) : json({ error: "not_found" }, 404);
});
