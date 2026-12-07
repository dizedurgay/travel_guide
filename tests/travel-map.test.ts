import { describe, expect, it } from "vitest";
import { countryStatuses, groupByCountry, travelStats, type TravelMark } from "@/lib/travel-map";

const m = (kind: "country" | "city", ref: string, status: "visited" | "wish", country = ref): TravelMark => ({
  kind,
  ref,
  status,
  country,
  name: ref,
});

describe("countryStatuses", () => {
  it("ülke işareti doğrudan boyanır", () => {
    expect(countryStatuses([m("country", "DE", "visited")]).get("DE")).toBe("visited");
  });
  it("şehir işareti ülkesine yansır", () => {
    const s = countryStatuses([m("city", "2988507", "wish", "FR")]);
    expect(s.get("FR")).toBe("wish");
  });
  it("gidildi, gitmek isteniyor'un önüne geçer (sıradan bağımsız)", () => {
    const a = [m("country", "FR", "wish"), m("city", "2988507", "visited", "FR")];
    expect(countryStatuses(a).get("FR")).toBe("visited");
    expect(countryStatuses([...a].reverse()).get("FR")).toBe("visited");
  });
});

describe("travelStats", () => {
  it("ülke ve şehir sayıları + dünya yüzdesi", () => {
    const s = travelStats([
      m("country", "DE", "visited"),
      m("city", "745044", "visited", "TR"),
      m("city", "2988507", "wish", "FR"),
      m("country", "JP", "wish"),
    ]);
    expect(s).toEqual({ visitedCountries: 2, wishCountries: 2, visitedCities: 1, wishCities: 1, worldPercent: 1 });
  });
});

describe("groupByCountry", () => {
  it("ülke işaretini ve şehirleri birlikte gruplar", () => {
    const g = groupByCountry([m("city", "1", "visited", "TR"), m("country", "TR", "visited"), m("city", "2", "visited", "TR")]);
    expect(g).toHaveLength(1);
    expect(g[0].self?.ref).toBe("TR");
    expect(g[0].cities.map((c) => c.ref)).toEqual(["1", "2"]);
  });
});
