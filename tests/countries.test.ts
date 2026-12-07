import { describe, expect, it } from "vitest";
import { buildCountryIndex, searchCountryIndex, type CountryEntry } from "@/lib/country-search";

const tr = new Intl.DisplayNames(["tr"], { type: "region" });
const en = new Intl.DisplayNames(["en"], { type: "region" });
const entry = (iso: string, aliases: string[] = []): CountryEntry => ({
  iso,
  names: { tr: tr.of(iso)!, en: en.of(iso)! },
  aliases,
  lat: 0,
  lng: 0,
});
const index = buildCountryIndex([
  entry("TR", ["Turkey"]),
  entry("DE"),
  entry("KR"),
  entry("KP"),
  entry("TT"),
  entry("MT"),
  entry("US"),
]);
const isoOf = (q: string, lang: "tr" | "en" = "tr") => searchCountryIndex(index, q, lang).map((r) => r.iso);

describe("ülke araması", () => {
  it("Türkçe ad, aksan ve büyük/küçük harf farkı", () => {
    expect(isoOf("türk")[0]).toBe("TR");
    expect(isoOf("turkiye")[0]).toBe("TR");
    expect(isoOf("TÜRKİYE")[0]).toBe("TR");
  });
  it("İngilizce ad ve eski ad (Turkey)", () => {
    expect(isoOf("germany")[0]).toBe("DE");
    expect(isoOf("turkey")[0]).toBe("TR");
  });
  it("Türkçe ad: Almanya", () => {
    expect(isoOf("almanya")[0]).toBe("DE");
  });
  it("ISO kodu tam eşleşme önce gelir", () => {
    expect(isoOf("tr")[0]).toBe("TR");
  });
  it("kelime başı eşleşmesi: kore → iki Kore", () => {
    expect(isoOf("kore").sort()).toEqual(["KP", "KR"]);
  });
  it("sonuç dili seçilebilir", () => {
    expect(searchCountryIndex(index, "almanya", "en")[0].name).toBe("Germany");
    expect(searchCountryIndex(index, "germany", "tr")[0].name).toBe("Almanya");
  });
  it("tek harf aramaz", () => expect(isoOf("t")).toEqual([]));
});
