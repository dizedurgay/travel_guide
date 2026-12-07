import { describe, expect, it } from "vitest";
import { localName, nameFromWikiTitle } from "@/lib/names";
import { cleanOutput, splitSentences } from "@/lib/translate-text";

describe("nameFromWikiTitle", () => {
  it("parantezli açıklamayı atar", () => {
    expect(nameFromWikiTitle("Ayasofya (müze)")).toBe("Ayasofya");
    expect(nameFromWikiTitle("Kolezyum")).toBe("Kolezyum");
  });
  it("liste ve ad alanlı başlıkları kullanmaz", () => {
    expect(nameFromWikiTitle("Liste: Roma'daki müzeler")).toBeUndefined();
    expect(nameFromWikiTitle("List of museums in Rome")).toBeUndefined();
    expect(nameFromWikiTitle(undefined)).toBeUndefined();
  });
});

describe("localName", () => {
  it("dildeki adı, yoksa yerel adı verir", () => {
    const c = { name: "Munich", names: { tr: "Münih" } };
    expect(localName(c, "tr")).toBe("Münih");
    expect(localName(c, "en")).toBe("Munich");
    expect(localName({ name: "Colosseo" }, "tr")).toBe("Colosseo");
  });
});

describe("splitSentences", () => {
  it("cümlelere böler, kısaltma ve ondalıklarda bölmez", () => {
    const s = splitSentences(
      "St. Peter's Basilica is a church. It was built c. 1506 and is 136.6 m tall! Visitors come daily.",
    );
    expect(s).toEqual([
      "St. Peter's Basilica is a church.",
      "It was built c. 1506 and is 136.6 m tall!",
      "Visitors come daily.",
    ]);
  });
  it("boş metin", () => {
    expect(splitSentences("  ")).toEqual([]);
  });
});

describe("cleanOutput", () => {
  it("tekrar döngülerini ve noktalama boşluklarını temizler", () => {
    expect(cleanOutput("Bu bir bir bir bir müze .")).toBe("Bu bir müze.");
  });
});
