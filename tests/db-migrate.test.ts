import { describe, expect, it } from "vitest";
import type { ClientBase } from "pg";
import { databaseUrl, DEFAULT_DATABASE_URL, poolMax } from "@/db/config";
import { checksum, migrate } from "@/db/migrate";
import { MIGRATIONS } from "@/db/migrations";

/** Sorguları kaydeden sahte istemci; schema_migrations içeriği verilebilir */
function fakeClient(applied: { id: string; checksum: string }[] = [], failOn?: string) {
  const log: string[] = [];
  const client = {
    query: async (text: string, params?: unknown[]) => {
      log.push(text.trim().split(/\s+/).slice(0, 3).join(" ") + (params ? ` ${JSON.stringify(params)}` : ""));
      if (failOn && text.includes(failOn)) throw new Error("boom");
      if (text.startsWith("SELECT id, checksum")) return { rows: applied };
      return { rows: [] };
    },
  } as unknown as ClientBase;
  return { client, log };
}

const quiet = () => {};
const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

describe("migration listesi", () => {
  it("kimlikler benzersiz ve artan sırada", () => {
    const ids = MIGRATIONS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
    expect(ids[0]).toBe("0001_init");
  });
  it("checksum satır sonundan (CRLF/LF) etkilenmez", () => {
    expect(checksum("a\r\nb")).toBe(checksum("a\nb"));
    expect(checksum("a")).not.toBe(checksum("b"));
  });
});

describe("migrate", () => {
  const ms = [
    { id: "0001_a", sql: "CREATE TABLE a()" },
    { id: "0002_b", sql: "CREATE TABLE b()" },
  ];

  it("bekleyenleri sırayla, her birini kendi transaction'ında ve kilit altında uygular", async () => {
    const { client, log } = fakeClient([{ id: "0001_a", checksum: checksum(ms[0].sql) }]);
    const r = await migrate(client, ms, quiet);
    expect(r).toEqual({ applied: ["0002_b"], current: "0002_b", unknown: [] });
    expect(log[0]).toContain("pg_advisory_lock");
    expect(log.filter((l) => l.startsWith("CREATE TABLE a"))).toHaveLength(0);
    const i = log.findIndex((l) => l.startsWith("CREATE TABLE b"));
    expect(log[i - 1]).toBe("BEGIN");
    expect(log[i + 2]).toBe("COMMIT");
    expect(log.at(-1)).toContain("pg_advisory_unlock");
  });

  it("uygulanmış bir migration değiştirildiyse durur", async () => {
    const { client, log } = fakeClient([{ id: "0001_a", checksum: "eski" }]);
    await expect(migrate(client, ms, quiet)).rejects.toThrow(/0001_a.*değiştirilmiş/);
    expect(log.some((l) => l.startsWith("CREATE TABLE b"))).toBe(false);
    expect(log.at(-1)).toContain("pg_advisory_unlock");
  });

  it("hata veren migration geri alınır, sonrakiler çalışmaz", async () => {
    const { client, log } = fakeClient([], "CREATE TABLE a");
    await expect(migrate(client, ms, quiet)).rejects.toThrow(/0001_a uygulanamadı/);
    expect(log).toContain("ROLLBACK");
    expect(log.some((l) => l.startsWith("CREATE TABLE b"))).toBe(false);
  });

  it("veritabanında kodda olmayan migration varsa uyarır ama durmaz", async () => {
    const { client } = fakeClient([
      { id: "0001_a", checksum: checksum(ms[0].sql) },
      { id: "0002_b", checksum: checksum(ms[1].sql) },
      { id: "0003_new", checksum: "x" },
    ]);
    const r = await migrate(client, ms, quiet);
    expect(r.unknown).toEqual(["0003_new"]);
    expect(r.current).toBe("0003_new");
  });
});

describe("bağlantı ayarları", () => {
  it("geliştirmede DATABASE_URL yoksa yerel Docker veritabanı", () => {
    expect(databaseUrl(env({ NODE_ENV: "development" }))).toBe(DEFAULT_DATABASE_URL);
  });
  it("üretimde DATABASE_URL zorunlu", () => {
    expect(() => databaseUrl(env({ NODE_ENV: "production" }))).toThrow(/DATABASE_URL/);
    expect(databaseUrl(env({ NODE_ENV: "production", DATABASE_URL: " postgres://x " }))).toBe("postgres://x");
    expect(databaseUrl(env({ NODE_ENV: "production", ALLOW_DEFAULT_DATABASE: "1" }))).toBe(DEFAULT_DATABASE_URL);
  });
  it("havuz boyutu", () => {
    expect(poolMax(env({}))).toBe(10);
    expect(poolMax(env({ DATABASE_POOL_MAX: "25" }))).toBe(25);
    expect(poolMax(env({ DATABASE_POOL_MAX: "abc" }))).toBe(10);
  });
});
