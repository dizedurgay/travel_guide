import { describe, expect, it } from "vitest";
import { imageCors } from "@/lib/images";

describe("görsel CORS", () => {
  it("yalnızca CORS başlığı gönderen Wikimedia sunucularında çerezsiz istek", () => {
    expect(imageCors("https://upload.wikimedia.org/wikipedia/commons/f/f5/A.JPG")).toBe("anonymous");
    expect(imageCors("https://thumb.wikimedia.org/wikipedia/commons/thumb/0/03/A.jpg/500px-A.jpg")).toBe("anonymous");
    expect(imageCors("https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg")).toBeUndefined();
    expect(imageCors("https://example.com/a.jpg")).toBeUndefined();
    expect(imageCors("/flags/TR.svg")).toBeUndefined();
    expect(imageCors(null)).toBeUndefined();
  });
});
