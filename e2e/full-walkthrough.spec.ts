import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createCommerceFixture, ensureTestUserRole, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";

/**
 * Sanal eşleştirme: sentetik müşteri + sentetik usta + admin, izole yerel Supabase.
 * 1) Her rol kendi bütün sayfalarını gezer: 500 yok, "Application error" yok, konsol hatası yok, API 5xx yok, ana başlık var.
 * 2) Yaşam döngüsü arayüzden: müşteri sipariş verir → iki taraf sipariş sayfasında mesajlaşır (bildirim listesine düşer)
 *    → iş biter → müşteri değerlendirir → usta yanıtlar → herkese açık profilde görünür → admin sipariş dosyası ve yorumlar.
 */

type Collected = { consoleErrors: string[]; apiFailures: string[]; pageErrors: string[] };
function collect(page: Page): Collected {
  const bag: Collected = { consoleErrors: [], apiFailures: [], pageErrors: [] };
  page.on("console", message => {
    if (message.type() !== "error") return;
    const text = message.text();
    // Geliştirme sunucusunun bilinen gürültüsü (hidrasyon uyarısı değil, ağ iptali) dışarıda tutulur.
    if (/net::ERR_ABORTED|Failed to load resource: the server responded with a status of 4\d\d/.test(text)) return;
    bag.consoleErrors.push(text.slice(0, 300));
  });
  page.on("pageerror", error => bag.pageErrors.push(String(error.message).slice(0, 300)));
  page.on("response", response => {
    if (response.url().includes("/api/") && response.status() >= 500) bag.apiFailures.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
  });
  return bag;
}

async function crawl(page: Page, who: string, routes: string[], bag: Collected) {
  const problems: string[] = [];
  for (const route of routes) {
    // Bazı sayfalar açılırken adres çubuğunu kendisi düzeltir (ör. ilçe parametresi): ilk gezinti iptal olursa bir kez yinelenir.
    let response = await page.goto(route, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => null);
    if (!response) { await page.waitForTimeout(1_000); response = await page.goto(route, { waitUntil: "commit", timeout: 60_000 }).catch(() => null); }
    await page.waitForLoadState("domcontentloaded").catch(() => undefined);
    const status = response?.status() ?? 0;
    if (status >= 500) problems.push(`${who} ${route}: HTTP ${status}`);
    const url = new URL(page.url());
    if (url.pathname.startsWith("/login")) problems.push(`${who} ${route}: giriş sayfasına düştü`);
    const body = await page.locator("body").innerText().catch(() => "");
    if (/Application error|Internal Server Error|Unhandled Runtime Error/i.test(body)) problems.push(`${who} ${route}: çalışma zamanı hatası`);
    // Başlık istemci tarafında veriyle çizilebilir: hidrasyon/veri için 20 sn beklenir.
    const h1Visible = await page.locator("h1:visible").first().waitFor({ state: "visible", timeout: 20_000 }).then(() => true, () => false);
    if (!h1Visible) problems.push(`${who} ${route}: görünür h1 yok`);
    // Yatay taşma masaüstünde de olmamalı.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) problems.push(`${who} ${route}: ${overflow}px yatay taşma`);
  }
  for (const item of bag.pageErrors) problems.push(`${who} sayfa hatası: ${item}`);
  for (const item of bag.apiFailures) problems.push(`${who} API: ${item}`);
  for (const item of bag.consoleErrors) problems.push(`${who} konsol: ${item}`);
  return problems;
}

test.describe("sanal eşleştirme: her rol, her sayfa, tam yaşam döngüsü", () => {
  test("müşteri sipariş verir, taraflar mesajlaşır, iş biter, değerlendirme ve usta yanıtı herkese açık profile ve admin'e ulaşır; her rol bütün sayfalarını temiz gezer", async ({ browser }) => {
    test.setTimeout(600_000);
    skipUnlessLocalSupabase();
    const db = getTestAdminClient();
    const customerEmail = uniqueE2EEmail("walk-customer"), providerEmail = uniqueE2EEmail("walk-provider"), adminEmail = uniqueE2EEmail("walk-admin");
    const customerId = await ensureTestUserRole(customerEmail, "customer");
    const ownerId = await ensureTestUserRole(providerEmail, "provider");
    await ensureTestUserRole(adminEmail, "admin");
    const prepared = await createCommerceFixture(ownerId);
    expect((await db.from("app_settings").upsert({ key: "pay_at_door_enabled", value: "true" })).error).toBeNull();

    const cCtx = await browser.newContext(), pCtx = await browser.newContext(), aCtx = await browser.newContext();
    try {
      const c = await cCtx.newPage(), p = await pCtx.newPage(), a = await aCtx.newPage();
      const cBag = collect(c), pBag = collect(p), aBag = collect(a);
      await loginWithEmailMagicLink(c, { email: customerEmail, existingUserId: customerId, nextPath: "/account" });
      await loginWithEmailMagicLink(p, { email: providerEmail, existingUserId: ownerId, role: "provider", nextPath: "/provider-dashboard" });
      await loginWithEmailMagicLink(a, { email: adminEmail, role: "admin", nextPath: "/admin" });

      // ---- 1) Müşteri gerçek API ile sipariş verir (ServiceBooking'in gönderdiği aynı yük) ----
      const quote = await c.request.get(`/api/commerce/quote?offering=${prepared.offeringId}`);
      expect(quote.status()).toBe(200);
      const { quote: q } = await quote.json();
      const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
      const slots = await c.request.get(`/api/commerce/slots?offering=${prepared.offeringId}&day=${day}&district=${prepared.districtId}`);
      expect(slots.ok()).toBe(true);
      const { slots: list } = await slots.json();
      expect(list.length).toBeGreaterThan(0);
      const placed = await c.request.post("/api/commerce/orders", { data: { offeringId: prepared.offeringId, districtId: prepared.districtId, startsAt: list[0].starts_at, address: "E2E sentetik adres 12", idempotencyKey: crypto.randomUUID(), expectedTotalMinor: q.total_minor, feeConsent: true, termsVersion: q.terms_version, paymentMethod: "PAY_AT_DOOR", note: "E2E walkthrough notu", legalAccepted: true, legalVersion: "mesafeli-hizmet-2026-11-24", earlyStartConsent: true } });
      expect(placed.status(), await placed.text()).toBe(201);
      const { order } = await placed.json();
      expect(order.status).toBe("CONFIRMED");

      // Müşteri siparişini listede ve sayfada görür; usta da panelinde görür.
      await c.goto("/orders");
      await expect(c.getByText(`E2E Service ${prepared.serviceId}`).first()).toBeVisible({ timeout: 30_000 });
      await c.goto(`/orders/${order.id}`);
      await expect(c.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      await p.goto("/provider-dashboard/orders");
      await expect(p.getByText("E2E sentetik adres 12").or(p.getByText(`E2E Service ${prepared.serviceId}`)).first()).toBeVisible({ timeout: 30_000 });

      // ---- 2) İki taraf sipariş sayfasında mesajlaşır; karşı taraf görür; bildirim listesine düşer ----
      await p.goto(`/orders/${order.id}`);
      const chatInput = (page: Page) => page.locator(`#chat-${order.id}`);
      await expect(chatInput(c)).toBeVisible({ timeout: 30_000 });
      await chatInput(c).fill("Merhaba, kapı zili çalışmıyor; lütfen arayın. Telefonum 0532 111 22 33");
      await c.getByRole("button", { name: "Gönder", exact: true }).click();
      await expect(c.locator("#order-chat")).toContainText("kapı zili", { timeout: 20_000 });
      // Numara maskelenir: veritabanında ve karşı tarafın ekranında ham numara yoktur.
      await expect.poll(async () => (await db.from("order_messages" as never).select("body").eq("order_id" as never, order.id as never)).data?.length ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);
      const stored = (await db.from("order_messages" as never).select("body").eq("order_id" as never, order.id as never)).data as unknown as Array<{ body: string }>;
      expect(stored.map(m => m.body).join(" ")).not.toContain("0532 111 22 33");
      await p.reload();
      await expect(p.locator("#order-chat")).toContainText("kapı zili", { timeout: 30_000 });
      await expect(p.locator("#order-chat")).not.toContainText("0532 111 22 33");
      await chatInput(p).fill("Tamam, 10 dakikaya oradayım.");
      await p.getByRole("button", { name: "Gönder", exact: true }).click();
      await expect(p.locator("#order-chat")).toContainText("10 dakikaya", { timeout: 20_000 });
      await c.reload();
      await expect(c.locator("#order-chat")).toContainText("10 dakikaya", { timeout: 30_000 });
      // Anlık bildirim listeye de yazılır (usta → müşteri mesajı).
      await c.goto("/account/notifications");
      await expect(c.getByText("Ustandan yeni mesaj").first()).toBeVisible({ timeout: 30_000 });

      // ---- 3) İş tamamlanır (konum/Face ID adımları trust-flow'da ayrıca doğrulanır) ----
      const done = await db.from("commerce_orders").update({ status: "COMPLETED", service_completed_at: new Date().toISOString(), payment_status: "PAID" }).eq("id", order.id);
      expect(done.error).toBeNull();

      // ---- 4) Müşteri değerlendirir (arayüz) ----
      await c.goto(`/orders/${order.id}`);
      const review = c.locator("#order-review");
      await expect(review).toBeVisible({ timeout: 30_000 });
      await review.locator("select").selectOption("5");
      await review.locator("textarea").fill("E2E: Usta zamanında geldi, işi temiz bitirdi.");
      await review.getByRole("button", { name: "Değerlendirmeyi Gönder" }).click();
      await expect(review.getByRole("status")).toContainText("kaydedildi", { timeout: 20_000 });

      // ---- 5) Usta yanıtlar (arayüz) ----
      await p.goto("/provider-dashboard/reviews");
      await expect(p.getByText("E2E: Usta zamanında geldi")).toBeVisible({ timeout: 30_000 });
      await p.locator("textarea[name=reply]").first().fill("E2E: Teşekkürler, yine bekleriz.");
      await p.locator("textarea[name=reply]").first().locator("xpath=ancestor::form").getByRole("button").click();
      await expect(p.getByText("E2E: Teşekkürler, yine bekleriz.")).toBeVisible({ timeout: 20_000 });

      // ---- 6) Herkese açık profilde doğrulanmış yorum + yanıt; girişsiz ziyaretçi de görür ----
      const guest = await browser.newPage();
      try {
        await guest.goto(`/providers/${prepared.provider.id}`);
        await expect(guest.getByText("E2E: Usta zamanında geldi")).toBeVisible({ timeout: 30_000 });
        await expect(guest.getByText("E2E: Teşekkürler, yine bekleriz.")).toBeVisible();
        await expect(guest.getByText("Doğrulanmış sipariş").first()).toBeVisible();
      } finally { await guest.close(); }

      // ---- 7) Admin sipariş dosyasını ve yorumu görür; usta sayfası Evim'de geçmiş olarak durur ----
      await a.goto(`/admin/orders/${order.id}`);
      await expect(a.getByText("E2E sentetik adres 12").or(a.getByText(`E2E Service ${prepared.serviceId}`)).first()).toBeVisible({ timeout: 30_000 });
      await a.goto("/admin/reviews");
      await expect(a.getByText("E2E: Usta zamanında geldi")).toBeVisible({ timeout: 30_000 });
      await c.goto("/account?view=home");
      await expect(c.getByText(`E2E Service ${prepared.serviceId}`).first()).toBeVisible({ timeout: 30_000 });

      // ---- 8) Her rol bütün sayfalarını gezer ----
      const customerRoutes = ["/account", "/account?view=messages", "/account?view=settings", "/account/notifications", "/account/requests", "/account/applications", "/orders", `/orders/${order.id}`, `/orders/${order.id}/belgeler`, "/dashboard", "/dashboard/requests", "/request", "/services", "/providers", `/providers/${prepared.provider.id}`, "/guven", "/sss", "/hesap-silme"];
      const providerRoutes = ["/provider-dashboard", "/provider-dashboard/orders", "/provider-dashboard/calendar", "/provider-dashboard/messages", "/provider-dashboard/notifications", "/provider-dashboard/earnings", "/provider-dashboard/payment-info", "/provider-dashboard/profile", "/provider-dashboard/requests", "/provider-dashboard/reviews", "/provider-dashboard/store", "/provider-dashboard/documents", `/orders/${order.id}`];
      const adminRoutes = ["/admin", "/admin/audit", "/admin/catalog", "/admin/interest", "/admin/investor", "/admin/marketplace", "/admin/notifications", `/admin/orders/${order.id}`, "/admin/payments", "/admin/provider-applications", "/admin/providers", `/admin/providers?id=${prepared.provider.id}`, "/admin/revenue", "/admin/reviews", "/admin/service-requests", "/admin/settings", "/admin/setup", "/admin/support", "/admin/users", `/admin/users/${customerId}`, "/admin/verifications"];
      const problems = [
        ...await crawl(c, "müşteri", customerRoutes, cBag),
        ...await crawl(p, "usta", providerRoutes, pBag),
        ...await crawl(a, "admin", adminRoutes, aBag),
      ];
      expect(problems, "Rol sayfalarında sorun yok").toEqual([]);
    } finally {
      await Promise.all([cCtx.close(), pCtx.close(), aCtx.close()]);
    }
  });
});
