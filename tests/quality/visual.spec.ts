import path from "node:path";
import { expect, settle, test } from "./fixtures";
import { VISUAL_ROUTES, VISUAL_WIDTHS, slug } from "./routes";

// Görsel regresyon: onaylı temel görüntülerden sapma yakalanır. Temel görüntü yalnızca Chromium'da tutulur
// (motorlar arası yazı tipi farkı sahte alarm üretir; yerleşim tüm motorlarda layout.spec.ts ile denetlenir).
// Eksik/farklı temel asla kendiliğinden kabul edilmez: tests/quality/README.md'deki elle onay adımı gerekir.
test.describe("görsel regresyon", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "temel görüntüler yalnızca Chromium'da");
  for (const route of VISUAL_ROUTES) {
    for (const width of VISUAL_WIDTHS) {
      test(`${route} @${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await page.goto(route, { waitUntil: "load" });
        await settle(page);
        // Zamana bağlı, her açılışta değişebilen öğeler maskelenir; yerleşimleri yine görünür.
        await expect(page).toHaveScreenshot(`${slug(route)}-${width}.png`, {
          fullPage: true,
          mask: [page.locator("[data-visual-mask], time, video")],
          stylePath: path.resolve("tests/quality/screenshot.css"),
        });
      });
    }
  }
});
