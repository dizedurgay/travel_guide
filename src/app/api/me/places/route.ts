import { json, readJson, withUser } from "@/lib/api";
import { listMarks, removeMark, setMark } from "@/lib/user-places";
import { createLimiter } from "@/lib/rate-limit";

const limited = createLimiter(60, 60_000);
const KINDS = new Set(["country", "city"]);
const STATUSES = new Set(["visited", "wish"]);
const REF = /^([A-Z]{2}|\d{1,10}|osm-[nwr]-\d{1,12})$/;

export const GET = withUser(async (user) => json({ marks: await listMarks(user.id) }));

export const PUT = withUser(async (user, req) => {
  const body = await readJson<{ kind: string; ref: string; status: string }>(req);
  const kind = body?.kind ?? "";
  const ref = body?.ref ?? "";
  const status = body?.status ?? "";
  if (!KINDS.has(kind) || !STATUSES.has(status) || typeof ref !== "string" || !REF.test(ref)) {
    return json({ error: "invalid" }, 400);
  }
  if (limited(String(user.id))) return json({ error: "rate_limited" }, 429);
  const ok = await setMark(user.id, kind as "country" | "city", ref, status as "visited" | "wish");
  if (!ok) return json({ error: "not_found" }, 404);
  return json({ marks: await listMarks(user.id) });
});

export const DELETE = withUser(async (user, req) => {
  const sp = new URL(req.url).searchParams;
  const kind = sp.get("kind") ?? "";
  const ref = sp.get("ref") ?? "";
  if (!KINDS.has(kind) || !REF.test(ref)) return json({ error: "invalid" }, 400);
  await removeMark(user.id, kind as "country" | "city", ref);
  return json({ marks: await listMarks(user.id) });
});
