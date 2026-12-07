import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_PLACES, MINOR_HISTORIC, pickPlaces, rowToElement, type Element } from "@/lib/osm-elements";

const loadSql = fs.readFileSync(path.join(__dirname, "..", "scripts", "osm", "load.sql"), "utf8");

describe("rowToElement", () => {
  it("düğüm konumu lat/lon, yol ve ilişki center olarak gelir; bigint kimlik sayıya çevrilir", () => {
    expect(rowToElement({ osm_type: "node", osm_id: "12823905493", tags: { name: "A" }, lat: 41, lng: 29 })).toEqual({
      type: "node",
      id: 12823905493,
      lat: 41,
      lon: 29,
      tags: { name: "A" },
    });
    expect(rowToElement({ osm_type: "way", osm_id: 5, tags: {}, lat: 1, lng: 2 })).toEqual({
      type: "way",
      id: 5,
      center: { lat: 1, lon: 2 },
      tags: {},
    });
  });
  it("bilinmeyen tür ya da bozuk kimlik elenir", () => {
    expect(rowToElement({ osm_type: "area", osm_id: 1, tags: {}, lat: 0, lng: 0 })).toBeNull();
    expect(rowToElement({ osm_type: "node", osm_id: "abc", tags: {}, lat: 0, lng: 0 })).toBeNull();
  });
});

describe("pickPlaces", () => {
  const cafe = (id: number, name: string, extra: Record<string, string> = {}): Element => ({
    type: "node",
    id,
    lat: 41,
    lon: 29,
    tags: { amenity: "cafe", name, ...extra },
  });

  it("aynı kimlik bir kez, aynı adlılardan etiketi zengin olan kalır", () => {
    const out = pickPlaces(
      [cafe(1, "Kahve"), cafe(1, "Kahve"), cafe(2, "kahve", { opening_hours: "Mo-Su 08:00-20:00", website: "x" })],
      "cafe",
    );
    expect(out.map((p) => p.id)).toEqual(["node/2"]);
  });

  it("zenginliğe göre sıralar ve en fazla MAX_PLACES yer döndürür", () => {
    const many = Array.from({ length: MAX_PLACES + 20 }, (_, i) => cafe(i + 1, `K${i}`, i === 7 ? { wikidata: "Q1" } : {}));
    const out = pickPlaces(many, "cafe");
    expect(out).toHaveLength(MAX_PLACES);
    expect(out[0].id).toBe("node/8");
  });

  it("adı olmayanlar ve kategori dışı öğeler elenir", () => {
    const out = pickPlaces(
      [{ type: "node", id: 9, lat: 0, lon: 0, tags: { amenity: "cafe" } }, { type: "node", id: 10, lat: 0, lon: 0, tags: { entrance: "main", name: "X" } }],
      "cafe",
    );
    expect(out).toEqual([]);
  });
});

describe("scripts/osm/load.sql kuralları overpass.ts ile aynı", () => {
  it("önemsiz tarihi türler listesi aynı", () => {
    expect(loadSql).toContain(`'^(${MINOR_HISTORIC})$'`);
  });
  it("kategori değerleri aynı", () => {
    expect(loadSql).toContain(`tags->>'amenity' = 'cafe'`);
    expect(loadSql).toContain(`tags->>'amenity' IN ('bar', 'pub', 'biergarten')`);
    expect(loadSql).toContain(`tags->>'tourism' = 'museum'`);
    expect(loadSql).toContain(`tags->>'tourism' = 'attraction' AND tags ? 'wikidata'`);
  });
  it("uygulamanın okuduğu her etiket tutulur", () => {
    for (const k of ["name", "name:tr", "name:en", "opening_hours", "wikidata", "wikipedia", "website", "phone", "cuisine", "brand:wikidata", "heritage"]) {
      expect(loadSql).toContain(`'${k}'`);
    }
    expect(loadSql).toContain("key LIKE 'addr:%'");
    expect(loadSql).toContain("key LIKE 'contact:%'");
  });
});
