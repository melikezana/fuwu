import fs from "node:fs/promises";
import path from "node:path";
import { expect, settle, test } from "./fixtures";
import { PUBLIC_ROUTES } from "./routes";

test.describe("bağlantı ve erişilebilirlik", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "motor bağımsız; bir kez çalışır");

  test("herkese açık sayfalardaki iç bağlantıların hiçbiri kırık değil", async ({ page, request, baseURL }) => {
    test.setTimeout(600_000);
    const origin = new URL(baseURL!).origin;
    const found = new Map<string, string>();
    for (const route of PUBLIC_ROUTES) {
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route, { waitUntil: "load" });
        await settle(page);
        const hrefs = await page.locator("a[href]").evaluateAll(links => links.map(link => (link as HTMLAnchorElement).href));
        for (const href of hrefs) {
          const url = new URL(href);
          if (url.origin !== origin || url.pathname.startsWith("/api/")) continue;
          url.hash = "";
          if (!found.has(url.toString())) found.set(url.toString(), route);
        }
      }
    }
    const broken: string[] = [];
    for (const [url, from] of found) {
      const response = await request.get(url, { maxRedirects: 0, failOnStatusCode: false });
      // 3xx kabul: korumalı sayfalar girişe yönlendirir. 4xx/5xx kırık bağlantıdır.
      if (response.status() >= 400) broken.push(`${response.status()} ${url.replace(origin, "")} (kaynak ${from})`);
    }
    expect(found.size, "taranan bağlantı sayısı").toBeGreaterThan(10);
    expect(broken, "kırık iç bağlantılar").toEqual([]);
  });

  test("WCAG 2.1 AA (axe): telefon ve masaüstünde ihlal yok", async ({ page }) => {
    test.setTimeout(600_000);
    const axe = await fs.readFile(path.resolve("node_modules/axe-core/axe.min.js"), "utf8");
    const violations: string[] = [];
    for (const route of PUBLIC_ROUTES) {
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(route, { waitUntil: "load" });
        await settle(page);
        await page.evaluate(`${axe};void 0`);
        const result = await page.evaluate(async () => {
          const engine = (window as unknown as { axe: { run: (target: Document, options: object) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> } }).axe;
          const run = await engine.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
          return run.violations.map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`);
        });
        for (const v of result) violations.push(`${route}@${width} ${v}`);
      }
    }
    expect(violations, "erişilebilirlik ihlalleri").toEqual([]);
  });
});
