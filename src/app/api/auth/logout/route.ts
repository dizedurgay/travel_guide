import { destroySession, sameOrigin } from "@/lib/auth";
import { json } from "@/lib/api";

export async function POST() {
  if (!(await sameOrigin())) return json({ error: "forbidden" }, 403);
  await destroySession();
  return json({ ok: true });
}
