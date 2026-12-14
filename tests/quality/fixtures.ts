import { test as base, expect } from "@playwright/test";

// Kalite testleri her ortamda aynı sonucu versin: üçüncü taraf istekleri (Google girişi, ölçüm betikleri)
// engellenir; yalnızca test sunucusunun kendisi yüklenir. Engellenen isteklerin konsol satırları
// uygulama hatası sayılmaz; uygulamanın kendi hataları her zaman sayılır.
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page, baseURL }, provide) => {
    const origin = new URL(baseURL!).origin;
    await page.route(url => new URL(url.toString()).origin !== origin && !url.toString().startsWith("data:") && !url.toString().startsWith("blob:"), route => route.abort("blockedbyclient"));
    const errors: string[] = [];
    page.on("pageerror", error => {
      // WebKit, test bir sonraki sayfaya geçerken iptal edilen Next.js arka plan ön yüklemesini (aynı köken, `_rsc=`)
      // "access control checks" hatası olarak bildirir. Bu gezinme iptalidir, uygulama hatası değildir; başka her hata sayılır.
      if (/[?&]_rsc=/.test(error.message) && /due to access control checks/.test(error.message)) return;
      errors.push(`pageerror ${error.message}`);
    });
    page.on("console", message => {
      if (message.type() !== "error") return;
      const where = message.location().url || "";
      const text = message.text();
      if (where && !where.startsWith(origin)) return;
      if (/ERR_BLOCKED_BY_CLIENT|blockedbyclient|net::ERR_FAILED/.test(text)) return;
      // Anahtarsız ortamda Vercel ölçüm uç noktası yok (production'da var).
      if (/\/_vercel\/(insights|speed-insights)\//.test(text + where)) return;
      errors.push(`${text}${where ? ` @${where.replace(origin, "")}` : ""}`);
    });
    await provide(errors);
  },
});

export { expect };

export async function settle(page: import("@playwright/test").Page) {
  await page.waitForLoadState("networkidle", { timeout: 4_000 }).catch(() => {});
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2_000))]));
}
