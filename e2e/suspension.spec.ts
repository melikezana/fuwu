import { expect, test } from "./fixtures";
import { createTrustFixture, ensureTestUserRole, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";

/**
 * Askıya alınmış kullanıcı: admin arayüzden askıya alır (neden zorunlu) → müşteri hesabında uyarı görür, sohbete yazamaz
 * (yaptırım veritabanında) → admin askıyı kaldırır → her şey geri gelir. Veri silinmez.
 */
test("admin bir müşteriyi askıya alır; müşteri uyarıyı görür ve yazamaz; askı kalkınca devam eder", async ({ browser }) => {
  test.setTimeout(240_000);
  skipUnlessLocalSupabase();
  const trust = await createTrustFixture();
  const adminEmail = uniqueE2EEmail("susp-admin");
  await ensureTestUserRole(adminEmail, "admin");
  const aCtx = await browser.newContext(), cCtx = await browser.newContext();
  try {
    const a = await aCtx.newPage(), c = await cCtx.newPage();
    await loginWithEmailMagicLink(a, { email: adminEmail, role: "admin", nextPath: `/admin/users/${trust.customerId}` });
    await loginWithEmailMagicLink(c, { email: trust.email, existingUserId: trust.customerId, nextPath: `/orders/${trust.id}` });
    // Müşteri askıdan önce yazabiliyor.
    await c.locator(`#chat-${trust.id}`).fill("Askıdan önce mesaj");
    await c.getByRole("button", { name: "Gönder", exact: true }).click();
    await expect(c.locator("#order-chat")).toContainText("Askıdan önce mesaj", { timeout: 20_000 });

    const form = a.getByTestId("suspend-user-form");
    await expect(form).toBeVisible({ timeout: 30_000 });
    await form.getByPlaceholder("Örn. müşteri şikâyeti inceleniyor").fill("E2E: şüpheli işlem inceleniyor");
    await form.getByRole("button", { name: "Hesabı askıya al" }).click();
    await expect(form.getByRole("status").filter({ hasText: "askıya alındı" })).toBeVisible({ timeout: 20_000 });

    // Müşteri: uyarı + sohbet reddedilir (sunucu/DB).
    await c.goto("/account");
    await expect(c.getByTestId("suspension-notice")).toBeVisible({ timeout: 30_000 });
    await c.goto(`/orders/${trust.id}`);
    await c.locator(`#chat-${trust.id}`).fill("Askıdayken mesaj");
    await c.getByRole("button", { name: "Gönder", exact: true }).click();
    await expect(c.locator("#order-chat")).toContainText(/askıya alındı/i, { timeout: 20_000 });
    await expect(c.locator("#order-chat")).not.toContainText("Askıdayken mesaj");

    // Admin askıyı kaldırır; müşteri yine yazabilir.
    await a.reload();
    await a.getByTestId("suspend-user-form").getByRole("button", { name: "Askıyı kaldır" }).click();
    await expect(a.getByTestId("suspend-user-form").getByRole("status").filter({ hasText: "Askı kaldırıldı" })).toBeVisible({ timeout: 20_000 });
    await c.goto("/account");
    await expect(c.getByTestId("suspension-notice")).toHaveCount(0);
    await c.goto(`/orders/${trust.id}`);
    await c.locator(`#chat-${trust.id}`).fill("Askı kalktı");
    await c.getByRole("button", { name: "Gönder", exact: true }).click();
    await expect(c.locator("#order-chat")).toContainText("Askı kalktı", { timeout: 20_000 });
  } finally {
    await Promise.all([aCtx.close(), cCtx.close()]);
  }
});
