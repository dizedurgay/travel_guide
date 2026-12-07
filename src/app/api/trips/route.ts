import { json, readJson, withUser } from "@/lib/api";
import { createTrip, listTrips, tripsContaining } from "@/lib/trips";

const PLACE_ID = /^(node|way|relation)\/\d+$/;

/** Planlar; ?placeId= verilirse o yerin bulunduğu planların kimlikleri de döner */
export const GET = withUser(async (user, req) => {
  const placeId = new URL(req.url).searchParams.get("placeId");
  const [list, containing] = await Promise.all([
    listTrips(user.id),
    placeId && PLACE_ID.test(placeId) ? tripsContaining(user.id, placeId) : Promise.resolve([]),
  ]);
  return json({ trips: list, containing });
});

export const POST = withUser(async (user, req) => {
  const body = await readJson<{ name: string }>(req);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return json({ error: "invalid_name" }, 400);
  const trip = await createTrip(user.id, name);
  if (trip === "limit") return json({ error: "limit" }, 409);
  return json({ trip }, 201);
});
