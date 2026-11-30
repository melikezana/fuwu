import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getCategoryArt } from "@/lib/category-art";

const catalogSlugs = [
  "tesisat", "elektrik-hizmeti", "temizlik", "boya-badana", "mobilya-montaj", "klima-beyaz-esya",
  "hali-yikama", "cilingir", "nakliye-yardimi", "bahce-bakimi", "havuz-bahce-bakimi", "havuz-bakimi", "ev-tadilati",
];

describe("category tile art", () => {
  it("gives every catalog category a realistic image that exists in public/", () => {
    for (const slug of catalogSlugs) {
      const src = getCategoryArt(slug);
      expect(src, slug).toMatch(/^\/images\/categories\/[a-z-]+\.webp$/);
      expect(existsSync(path.join("public", src!)), src!).toBe(true);
    }
  });

  it("falls back to the icon for unknown categories instead of borrowing another image", () => {
    expect(getCategoryArt("yeni-meslek")).toBeNull();
    expect(getCategoryArt("")).toBeNull();
  });

  it("ships the three how-it-works step images", () => {
    for (const file of ["adim-sec", "adim-saat", "adim-ode"]) {
      expect(existsSync(path.join("public/images/categories", `${file}.webp`)), file).toBe(true);
    }
  });
});
