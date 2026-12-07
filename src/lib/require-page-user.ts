import "server-only";
import { redirect } from "@/i18n/navigation";
import { getSessionUser, type SessionUser } from "./auth";

/** Sayfalar için: giriş yoksa giriş sayfasına (dönüşte bu sayfaya) yönlendirir */
export async function requirePageUser(locale: string, path: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect({ href: `/login?next=${encodeURIComponent(path)}`, locale });
  return user!;
}
