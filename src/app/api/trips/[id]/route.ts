import { json, readJson, withUser } from "@/lib/api";
import { deleteTrip, getTrip, renameTrip } from "@/lib/trips";

type Ctx = { params: Promise<{ id: string }> };
const tripId = async (ctx: Ctx) => {
  const { id } = await ctx.params;
  return /^\d{1,9}$/.test(id) ? Number(id) : null;
};

export const GET = withUser(async (user, _req, ctx: Ctx) => {
  const id = await tripId(ctx);
  const trip = id != null ? await getTrip(user.id, id) : null;
  return trip ? json({ trip }) : json({ error: "not_found" }, 404);
});

export const PATCH = withUser(async (user, req, ctx: Ctx) => {
  const id = await tripId(ctx);
  const body = await readJson<{ name: string }>(req);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (id == null) return json({ error: "not_found" }, 404);
  if (!name) return json({ error: "invalid_name" }, 400);
  return (await renameTrip(user.id, id, name)) ? json({ ok: true }) : json({ error: "not_found" }, 404);
});

export const DELETE = withUser(async (user, _req, ctx: Ctx) => {
  const id = await tripId(ctx);
  if (id == null) return json({ error: "not_found" }, 404);
  return (await deleteTrip(user.id, id)) ? json({ ok: true }) : json({ error: "not_found" }, 404);
});
