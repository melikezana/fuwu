import fs from "node:fs/promises";
import path from "node:path";
import { expect, settle, test } from "./fixtures";
import { inspectLayout } from "./inspect";
import { PUBLIC_ROUTES, WIDTHS, slug } from "./routes";

for (const route of PUBLIC_ROUTES) {
  test(`yerleşim ${route}`, async ({ page, browserName, consoleErrors: errors }, info) => {
    const rows: { width: number; issues: { kind: string; detail: string }[]; cls?: number }[] = [];
    const shots = path.resolve("artifacts/qa/screens", browserName);
    await fs.mkdir(shots, { recursive: true });
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      const response = await page.goto(route, { waitUntil: "load" });
      expect(response?.status(), `${route} durum kodu`).toBeLessThan(400);
      // Yazı tipleri ve geç yüklenen görseller oturduktan sonra ölç.
      await settle(page);
      const issues = await inspectLayout(page, { touch: width < 1024 });
      let cls: number | undefined;
      if (browserName === "chromium") {
        cls = await page.evaluate(() => new Promise<number>(resolve => {
          let total = 0;
          new PerformanceObserver(list => {
            for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) total += entry.value;
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => resolve(total), 300);
        }));
        if (cls > 0.1) issues.push({ kind: "layout-shift", detail: `CLS ${cls.toFixed(3)} > 0.1` });
      }
      rows.push({ width, issues, cls });
      if ([320, 390, 768, 1440].includes(width)) await page.screenshot({ path: path.join(shots, `${slug(route)}-${width}.png`), fullPage: true });
    }
    const report = JSON.stringify({ route, browser: browserName, rows: rows.filter(row => row.issues.length), errors }, null, 2);
    await fs.writeFile(path.join(shots, `${slug(route)}.json`), report);
    await info.attach("layout.json", { body: report, contentType: "application/json" });
    const failures = rows.flatMap(row => row.issues.map(issue => `${row.width}px ${issue.kind}: ${issue.detail}`));
    expect.soft(errors, `${route} konsol/hydration hatası`).toEqual([]);
    expect(failures, `${route} yerleşim sorunları`).toEqual([]);
  });
}
