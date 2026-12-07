import { getSessionUser } from "@/lib/auth";
import { json } from "@/lib/api";
import { tripCounts } from "@/lib/trips";
import { listMarks } from "@/lib/user-places";

/** Oturumdaki kullanıcı + harita işaretleri + plan sayıları (SessionProvider her sayfa açılışında çağırır) */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return json({ user: null, marks: [], trips: { trips: 0, items: 0 } });
  const [marks, trips] = await Promise.all([listMarks(user.id), tripCounts(user.id)]);
  return json({ user, marks, trips });
}
