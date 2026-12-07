import "server-only";
import { cookies } from "next/headers";

export const DEVICE_COOKIE = "tg_device";
const UUID = /^[0-9a-f-]{36}$/i;

export async function readDeviceId(): Promise<string | undefined> {
  const v = (await cookies()).get(DEVICE_COOKIE)?.value;
  return v && UUID.test(v) ? v : undefined;
}

/** Hesap olmadan "cihaz başına bir oy" için kalıcı, httpOnly kimlik */
export async function ensureDeviceId(): Promise<string> {
  const existing = await readDeviceId();
  if (existing) return existing;
  const id = crypto.randomUUID();
  (await cookies()).set(DEVICE_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365 * 2,
    path: "/",
  });
  return id;
}
