import { createSession, createUser, sameOrigin } from "@/lib/auth";
import { json, readJson } from "@/lib/api";
import { hashPassword, PASSWORD_MAX, PASSWORD_MIN, validEmail } from "@/lib/password";
import { clientIp, createLimiter } from "@/lib/rate-limit";

const limited = createLimiter(5, 10 * 60_000);

export async function POST(req: Request) {
  if (!(await sameOrigin())) return json({ error: "forbidden" }, 403);
  const body = await readJson<{ email: string; password: string; name: string }>(req);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) || null : null;
  if (!validEmail(email)) return json({ error: "invalid_email" }, 400);
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return json({ error: "weak_password" }, 400);
  if (limited(clientIp(req))) return json({ error: "rate_limited" }, 429);
  const id = await createUser(email, name, await hashPassword(password));
  if (id == null) return json({ error: "email_taken" }, 409);
  await createSession(id);
  return json({ user: { id, email, name } }, 201);
}
