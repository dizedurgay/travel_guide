import { describe, expect, it } from "vitest";
import { hashPassword, validEmail, verifyPassword } from "@/lib/password";

describe("şifre", () => {
  it("doğru şifreyi doğrular, yanlışı reddeder", async () => {
    const h = await hashPassword("gizli-sifre-123");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("gizli-sifre-123", h)).toBe(true);
    expect(await verifyPassword("gizli-sifre-124", h)).toBe(false);
  });
  it("her seferinde farklı tuz kullanır", async () => {
    expect(await hashPassword("aynı")).not.toBe(await hashPassword("aynı"));
  });
  it("Unicode biçim farkı aynı şifre sayılır (NFKC)", async () => {
    const h = await hashPassword("şifreİ");
    expect(await verifyPassword("s\u0327ifreI\u0307", h)).toBe(true);
  });
  it("bozuk ya da yabancı biçimdeki hash'i reddeder", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$2b$10$abc")).toBe(false);
    expect(await verifyPassword("x", "scrypt$99999999$8$1$aa$bb")).toBe(false);
  });
  it("e-posta doğrulama", () => {
    expect(validEmail("ali@example.com")).toBe(true);
    expect(validEmail("ali@example")).toBe(false);
    expect(validEmail("ali example.com")).toBe(false);
  });
});
