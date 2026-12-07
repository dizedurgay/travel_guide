import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { sessions, users } from "@/db/schema";

export const SESSION_COOKIE = "tg_session";
const SESSION_DAYS = 30;
/** Oturumun bitmesine bu kadar az kaldıysa süre uzatılır (her istekte DB'ye yazmamak için) */
const RENEW_WHEN_DAYS_LEFT = 25;

export type SessionUser = { id: number; email: string; name: string | null };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function setCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires,
    path: "/",
  });
}

export async function createSession(userId: number): Promise<void> {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  // Süresi dolmuş oturumları ara ara temizle
  if (Math.random() < 0.05) await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await setCookie(token, expiresAt);
}

/** Çerezdeki oturumun kullanıcısı; geçersiz ya da süresi dolmuşsa null */
export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const db = await getDb();
  const id = hashToken(token);
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.expiresAt.getTime() - Date.now() < RENEW_WHEN_DAYS_LEFT * 86400_000) {
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
    // Sunucu bileşenlerinde çerez yazılamaz; yalnızca route handler'larda yenilenir
    await setCookie(token, expiresAt).catch(() => {});
  }
  return { id: row.id, email: row.email, name: row.name };
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

export class AuthError extends Error {}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("unauthorized");
  return user;
}

export async function findUserByEmail(email: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = lower(${email})`)
    .limit(1);
  return rows[0] ?? null;
}

export async function createUser(email: string, name: string | null, passwordHash: string): Promise<number | null> {
  const db = await getDb();
  const rows = await db
    .insert(users)
    .values({ email, name, passwordHash })
    .onConflictDoNothing()
    .returning({ id: users.id });
  return rows[0]?.id ?? null;
}

/**
 * Değişiklik yapan isteklerde CSRF koruması: Origin başlığı varsa sitenin kendi adresi olmalı.
 * (Çerez SameSite=Lax; bu ek bir katman.)
 */
export async function sameOrigin(): Promise<boolean> {
  const h = await headers();
  const origin = h.get("origin");
  if (!origin) return true;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Oy için kimlik: girişliyse kullanıcı, değilse cihaz */
export const userVoterId = (userId: number) => `u:${userId}`;
