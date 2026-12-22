import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createCommerceFixture, ensureTestUserRole, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";
import { snap } from "./snap";
import { uxAudit } from "./ux-audit";

/**
 * Sanal eşleştirme: sentetik müşteri + sentetik usta + admin, izole yerel Supabase.
 * 1) Her rol kendi bütün sayfalarını gezer: 500 yok, "Application error" yok, konsol hatası yok, API 5xx yok, ana başlık var.
 * 2) Yaşam döngüsü arayüzden: müşteri sipariş verir → iki taraf sipariş sayfasında mesajlaşır (bildirim listesine düşer)
 *    → iş biter → müşteri değerlendirir → usta yanıtlar → herkese açık profilde görünür → admin sipariş dosyası ve yorumlar.
 */

type Collected = { consoleErrors: string[]; apiFailures: string[]; pageErrors: string[] };
function collect(page: Page): Collected {
  const bag: Collected = { consoleErrors: [], apiFailures: [], pageErrors: [] };
  const where = () => { try { return new URL(page.url()).pathname + new URL(page.url()).search; } catch { return "?"; } };
  page.on("console", message => {
    if (message.type() !== "error") return;
    // React hidrasyon mesajı bileşen ağacını ve öznitelik farkını ayrı argümanlarda taşır; text() kısaltılır. Tam metin argümanlardan alınır.
    void Promise.all(message.args().map(arg => arg.jsonValue().then(v => (typeof v === "string" ? v : JSON.stringify(v)), () => ""))).then(parts => handle(`${message.text()} ${parts.join(" ")}`));
  });
  const handle = (text: string) => {
    // Geliştirme sunucusunun bilinen gürültüsü (hidrasyon uyarısı değil, ağ iptali) dışarıda tutulur.
    if (/net::ERR_ABORTED|Failed to load resource: the server responded with a status of 4\d\d/.test(text)) return;
    // Chromium otomatik doldurma önizlemesi hidrasyondan önce girdiye `caret-color: transparent` ekler; React bunu uyuşmazlık
    // olarak raporlar. Ürün kodunda caret-color yoktur (grep); yalnızca bu tek öznitelikli fark yok sayılır, başka hidrasyon farkları sayılır.
    if (/hydrated but some attributes/.test(text) && /caret-color:\s*"?transparent/.test(text)) {
      const attributeDiffs = text.match(/(?:^|\s)[-+] [a-zA-Z-]+=/g) ?? [];
      if (attributeDiffs.every(diff => /style=$/.test(diff))) return;
    }
    // Hidrasyon uyuşmazlığında hangi öznitelik/bileşen olduğu mesajın sonunda yazar: tamamı tutulur.
    const flat = text.replace(/\s+/g, " ");
    // Hidrasyon mesajında asıl bilgi sondadır (+/- öznitelik satırları): baş 300 + son 2500 karakter tutulur.
    bag.consoleErrors.push(`[${where()}] ${flat.length > 2800 ? `${flat.slice(0, 300)} … ${flat.slice(-2500)}` : flat}`);
  };
  page.on("pageerror", error => bag.pageErrors.push(`[${where()}] ${String(error.message).slice(0, 300)}`));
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
    await uxAudit(page, who, route);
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

    // Müşteri ve usta telefonda (390×844), admin masaüstünde.
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    const cCtx = await browser.newContext(phone), pCtx = await browser.newContext(phone), aCtx = await browser.newContext();
    try {
      const c = await cCtx.newPage(), p = await pCtx.newPage(), a = await aCtx.newPage();
      const cBag = collect(c), pBag = collect(p), aBag = collect(a);
      await loginWithEmailMagicLink(c, { email: customerEmail, existingUserId: customerId, nextPath: "/account" });
      await loginWithEmailMagicLink(p, { email: providerEmail, existingUserId: ownerId, role: "provider", nextPath: "/provider-dashboard" });
      await loginWithEmailMagicLink(a, { email: adminEmail, role: "admin", nextPath: "/admin" });

      // ---- 1) Onaylı randevu (API ile sipariş verme commerce.spec'te doğrulanır; burada paylaşılan kapıda-ödeme ayarına dokunulmaz) ----
      const order = { id: crypto.randomUUID(), status: "CONFIRMED" };
      const starts = new Date(Date.now() + 3 * 86400000);
      const insert = await db.from("commerce_orders").insert({ id: order.id, customer_id: customerId, provider_id: prepared.provider.id, offering_id: prepared.offeringId, service_name: `E2E Service ${prepared.serviceId}`, scope: "E2E isolated scope.", provider_name: prepared.provider.name, district_id: prepared.districtId, district_name: "E2E District", address: "E2E sentetik adres 12", starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + 3600000).toISOString(), total_minor: 85000, commission_minor: 8500, provider_gross_minor: 76500, status: "CONFIRMED", payment_status: "UNPAID", payment_method: "PAY_AT_DOOR", customer_note: "E2E walkthrough notu", expires_at: new Date(Date.now() + 3600000).toISOString(), idempotency_key: crypto.randomUUID() });
      expect(insert.error).toBeNull();

      // Müşteri siparişini listede ve sayfada görür; usta da panelinde görür.
      await c.goto("/orders");
      await expect(c.getByText(`E2E Service ${prepared.serviceId}`).first()).toBeVisible({ timeout: 30_000 });
      await c.goto(`/orders/${order.id}`);
      await expect(c.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
      await snap(c, "01_musteri_siparis_sayfasi");
      await p.goto("/provider-dashboard/orders");
      await expect(p.getByText("E2E sentetik adres 12").or(p.getByText(`E2E Service ${prepared.serviceId}`)).first()).toBeVisible({ timeout: 30_000 });
      await snap(p, "02_usta_paneli_siparisler");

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
      await p.locator("#order-chat").scrollIntoViewIfNeeded().catch(() => undefined);
      await snap(p, "03_usta_sohbet_numara_maskeli");
      await chatInput(p).fill("Tamam, 10 dakikaya oradayım.");
      await p.getByRole("button", { name: "Gönder", exact: true }).click();
      await expect(p.locator("#order-chat")).toContainText("10 dakikaya", { timeout: 20_000 });
      await c.reload();
      await expect(c.locator("#order-chat")).toContainText("10 dakikaya", { timeout: 30_000 });
      // Anlık bildirim listeye de yazılır (usta → müşteri mesajı).
      await c.goto("/account/notifications");
      await expect(c.getByText("Ustandan yeni mesaj").first()).toBeVisible({ timeout: 30_000 });
      await snap(c, "04_musteri_bildirimler");

      // ---- 3) İş tamamlanır (konum/Face ID adımları trust-flow'da ayrıca doğrulanır) ----
      const done = await db.from("commerce_orders").update({ status: "COMPLETED", service_completed_at: new Date().toISOString(), payment_status: "PAID" }).eq("id", order.id);
      expect(done.error).toBeNull();

      // ---- 4) Müşteri değerlendirir (arayüz) ----
      await c.goto(`/orders/${order.id}`);
      const review = c.locator("#order-review");
      await expect(review).toBeVisible({ timeout: 30_000 });
      await review.locator("select").selectOption("5");
      await review.locator("textarea").fill("E2E: Usta zamanında geldi, işi temiz bitirdi.");
      await review.scrollIntoViewIfNeeded().catch(() => undefined);
      await snap(c, "05_musteri_degerlendirme");
      await review.getByRole("button", { name: "Değerlendirmeyi Gönder" }).click();
      await expect(review.getByRole("status")).toContainText("kaydedildi", { timeout: 20_000 });

      // ---- 5) Usta yanıtlar (arayüz) ----
      await p.goto("/provider-dashboard/reviews");
      await expect(p.getByText("E2E: Usta zamanında geldi").first()).toBeVisible({ timeout: 30_000 });
      await p.locator("textarea[name=reply]").first().fill("E2E: Teşekkürler, yine bekleriz.");
      await p.locator("textarea[name=reply]").first().locator("xpath=ancestor::form").getByRole("button").click();
      await expect(p.getByText("E2E: Teşekkürler, yine bekleriz.").first()).toBeVisible({ timeout: 20_000 });
      await snap(p, "06_usta_yorum_yaniti");

      // ---- 6) Herkese açık profilde doğrulanmış yorum + yanıt; girişsiz ziyaretçi de görür ----
      const guest = await browser.newPage();
      try {
        await guest.goto(`/providers/${prepared.provider.id}`);
        await expect(guest.getByText("E2E: Usta zamanında geldi").first()).toBeVisible({ timeout: 30_000 });
        await expect(guest.getByText("E2E: Teşekkürler, yine bekleriz.").first()).toBeVisible();
        await expect(guest.getByText("Doğrulanmış sipariş").first()).toBeVisible();
        await guest.getByText("E2E: Usta zamanında geldi").first().scrollIntoViewIfNeeded().catch(() => undefined);
        await snap(guest, "07_herkese_acik_profil_yorum");
      } finally { await guest.close(); }

      // ---- 7) Admin sipariş dosyasını ve yorumu görür; usta sayfası Evim'de geçmiş olarak durur ----
      await a.goto(`/admin/orders/${order.id}`);
      await expect(a.getByText("E2E sentetik adres 12").or(a.getByText(`E2E Service ${prepared.serviceId}`)).first()).toBeVisible({ timeout: 30_000 });
      await snap(a, "08_admin_siparis_dosyasi");
      await a.goto("/admin/reviews");
      await expect(a.getByText("E2E: Usta zamanında geldi").first()).toBeVisible({ timeout: 30_000 });
      await c.goto("/account?view=home");
      await expect(c.getByText(`E2E Service ${prepared.serviceId}`).first()).toBeVisible({ timeout: 30_000 });
      await snap(c, "09_musteri_evim");

      // ---- 8) Her rol bütün sayfalarını gezer ----
      const customerRoutes = ["/account", "/account?view=messages", "/account?view=settings", "/account/notifications", "/account/requests", "/account/applications", "/orders", `/orders/${order.id}`, `/orders/${order.id}/belgeler`, "/dashboard", "/dashboard/requests", "/request", "/services", "/providers", `/providers/${prepared.provider.id}`, "/guven", "/sss", "/hesap-silme"];
      const providerRoutes = ["/provider-dashboard", "/provider-dashboard/orders", "/provider-dashboard/calendar", "/provider-dashboard/messages", "/provider-dashboard/notifications", "/provider-dashboard/earnings", "/provider-dashboard/payment-info", "/provider-dashboard/profile", "/provider-dashboard/requests", "/provider-dashboard/reviews", "/provider-dashboard/store", "/provider-dashboard/documents", `/orders/${order.id}`];
      const adminRoutes = ["/admin", "/admin/audit", "/admin/catalog", "/admin/interest", "/admin/investor", "/admin/marketplace", "/admin/notifications", `/admin/orders/${order.id}`, "/admin/payments", "/admin/provider-applications", "/admin/providers", `/admin/providers?id=${prepared.provider.id}`, "/admin/revenue", "/admin/reviews", "/admin/service-requests", "/admin/settings", "/admin/setup", "/admin/support", "/admin/users", `/admin/users/${customerId}`, "/admin/verifications"];
      // Misafir (telefon): ilk izlenim sayfaları; persona denetimi için (sorun listesine girmez, yalnızca ölçüm + görüntü).
      const gCtx = await browser.newContext(phone);
      const g = await gCtx.newPage();
      try {
        for (const route of ["/", "/services", `/services/e2e-${prepared.serviceId}`, "/providers", `/providers/${prepared.provider.id}`, "/provider-application", "/login", "/guven", "/sss", "/iletisim"]) {
          await g.goto(route, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => null);
          await g.locator("h1:visible").first().waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined);
          await uxAudit(g, "misafir", route);
        }
      } finally { await gCtx.close(); }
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
