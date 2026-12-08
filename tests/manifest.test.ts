import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildManifest, MANIFEST_ICONS, THEME_COLOR } from "../src/lib/manifest";

describe("web app manifest", () => {
  it("her dil için kendi başlangıç adresi ve dili, ortak id ile", () => {
    const tr = buildManifest("tr", "açıklama");
    const en = buildManifest("en", "description");
    expect(tr.start_url).toBe("/tr");
    expect(en.start_url).toBe("/en");
    expect(tr.lang).toBe("tr");
    expect(en.lang).toBe("en");
    expect(tr.id).toBe(en.id);
    expect(tr.description).toBe("açıklama");
  });

  it("yüklenebilirlik için gereken alanlar", () => {
    const m = buildManifest("tr", "x");
    expect(m.name).toBe("Travel Guide");
    expect(m.short_name).toBeTruthy();
    expect(m.display).toBe("standalone");
    expect(m.scope).toBe("/");
    expect(m.start_url.startsWith(m.scope)).toBe(true);
    expect(m.theme_color).toBe(THEME_COLOR);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("192 ve 512 px simgeler ile maskable simge var ve dosyaları gerçekten bu boyutta", () => {
    const sizes = MANIFEST_ICONS.map((i) => `${i.sizes}/${i.purpose}`);
    expect(sizes).toContain("192x192/any");
    expect(sizes).toContain("512x512/any");
    expect(sizes).toContain("512x512/maskable");
    for (const icon of MANIFEST_ICONS) {
      const file = fs.readFileSync(path.join(process.cwd(), "public", icon.src));
      // PNG IHDR: genişlik 16. bayttan, yükseklik 20. bayttan itibaren (big-endian)
      expect(file.subarray(1, 4).toString()).toBe("PNG");
      const [w, h] = icon.sizes.split("x").map(Number);
      expect(file.readUInt32BE(16)).toBe(w);
      expect(file.readUInt32BE(20)).toBe(h);
    }
  });
});
