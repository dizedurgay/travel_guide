import "server-only";
import { NextResponse } from "next/server";
import { AuthError, getSessionUser, sameOrigin, type SessionUser } from "./auth";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function readJson<T extends object>(req: Request): Promise<Partial<T> | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Partial<T>) : null;
  } catch {
    return null;
  }
}

/**
 * Giriş gerektiren route'lar için sarmalayıcı: oturum yoksa 401, başka siteden gelen değişiklik
 * isteğinde 403 döner.
 */
export function withUser<A extends unknown[]>(
  handler: (user: SessionUser, req: Request, ...rest: A) => Promise<Response>,
) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    if (req.method !== "GET" && !(await sameOrigin())) return json({ error: "forbidden" }, 403);
    try {
      const user = await getSessionUser();
      if (!user) return json({ error: "unauthorized" }, 401);
      return await handler(user, req, ...rest);
    } catch (err) {
      if (err instanceof AuthError) return json({ error: "unauthorized" }, 401);
      throw err;
    }
  };
}
