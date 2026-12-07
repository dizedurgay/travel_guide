import { json, readJson, withUser } from "@/lib/api";
import { DURATION_MAX, DURATION_MIN, TIME_RE, validDate } from "@/lib/trip-schedule";
import { deleteItem, getTrip, updateItem, type ItemPatch } from "@/lib/trips";

type Ctx = { params: Promise<{ id: string; itemId: string }> };

async function ids(ctx: Ctx) {
  const { id, itemId } = await ctx.params;
  return /^\d{1,9}$/.test(id) && /^\d{1,9}$/.test(itemId) ? { tripId: Number(id), itemId: Number(itemId) } : null;
}

/** Tarih / saat / süre / not günceller; yanıt olarak güncel planı (uyarılarla) döndürür */
export const PATCH = withUser(async (user, req, ctx: Ctx) => {
  const p = await ids(ctx);
  const body = await readJson<Record<string, unknown>>(req);
  if (!p || !body) return json({ error: "invalid" }, 400);
  const patch: ItemPatch = {};
  if ("date" in body) {
    if (body.date === null || body.date === "") patch.date = null;
    else if (typeof body.date === "string" && validDate(body.date)) patch.date = body.date;
    else return json({ error: "invalid_date" }, 400);
  }
  if ("startTime" in body) {
    if (body.startTime === null || body.startTime === "") patch.startTime = null;
    else if (typeof body.startTime === "string" && TIME_RE.test(body.startTime)) patch.startTime = body.startTime;
    else return json({ error: "invalid_time" }, 400);
  }
  if ("durationMin" in body) {
    const d = Number(body.durationMin);
    if (!Number.isInteger(d) || d < DURATION_MIN || d > DURATION_MAX) return json({ error: "invalid_duration" }, 400);
    patch.durationMin = d;
  }
  if ("note" in body) {
    if (body.note !== null && typeof body.note !== "string") return json({ error: "invalid_note" }, 400);
    patch.note = body.note ? body.note.slice(0, 500) : null;
  }
  if (!(await updateItem(user.id, p.tripId, p.itemId, patch))) return json({ error: "not_found" }, 404);
  return json({ trip: await getTrip(user.id, p.tripId) });
});

export const DELETE = withUser(async (user, _req, ctx: Ctx) => {
  const p = await ids(ctx);
  if (!p || !(await deleteItem(user.id, p.tripId, p.itemId))) return json({ error: "not_found" }, 404);
  return json({ trip: await getTrip(user.id, p.tripId) });
});
