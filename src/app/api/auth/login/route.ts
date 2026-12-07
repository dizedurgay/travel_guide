import { createSession, findUserByEmail, sameOrigin } from "@/lib/auth";
import { json, readJson } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/password";
import { clientIp, createLimiter } from "@/lib/rate-limit";

// E-posta+IP başına dakikada 5 deneme
const limited = createLimiter(5, 60_000);
// Kullanıcı yokken de aynı sürede yanıt vermek için (e-posta var mı yok mu sızmasın)
let dummyHash: Promise<string> | null = null;

export async function POST(req: Request) {
  if (!(await sameOrigin())) return json({ error: "forbidden" }, 403);
  const body = await readJson<{ email: string; password: string }>(req);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  if (!email || !password) return json({ error: "invalid_credentials" }, 401);
  if (limited(`${email.toLowerCase()}|${clientIp(req)}`)) return json({ error: "rate_limited" }, 429);

  const user = await findUserByEmail(email);
  dummyHash ??= hashPassword("timing-equaliser");
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user || !ok) return json({ error: "invalid_credentials" }, 401);
  await createSession(user.id);
  return json({ user: { id: user.id, email: user.email, name: user.name } });
}
