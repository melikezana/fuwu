import { expect, test } from "./fixtures";
import { ensureTestUserRole, expectAuthenticated, findLatestEmailCode, loginWithEmailMagicLink, requestEmailLogin, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";

test.describe("auth flow", () => {
  test("email magic-link login creates a session", async ({ page }) => {
    skipUnlessLocalSupabase();

    await loginWithEmailMagicLink(page);
    await expectAuthenticated(page);
    await expect(page.getByTestId("login-options")).toBeHidden({ timeout: 15_000 });
  });

  // Bağlantı başka tarayıcıda açıldığında (Gmail uygulaması vb.) kullanıcı e-postadaki 6 haneli kodu aynı sayfada girer.
  test("email code login creates a session without opening the link", async ({ page }) => {
    skipUnlessLocalSupabase();
    const email = uniqueE2EEmail("code");
    await ensureTestUserRole(email, "customer");
    const requestedAt = await requestEmailLogin(page, email);
    const codeForm = page.locator('form[data-testid="email-code-form"]:visible');
    await expect(codeForm).toHaveCount(1);
    let code = "";
    await expect.poll(async () => { code = await findLatestEmailCode(page, email, requestedAt); return code; }, { timeout: 15_000 }).not.toBe("");
    await page.getByTestId("login-email-code-input").fill(code);
    await page.getByTestId("login-email-code-submit").click();
    // Kod doğrulanınca tam sayfa geçişi (hesap tamamlama ya da hedef); oturum çerezi bu geçişle sunucuya ulaşır.
    // Geçiş hızlı olursa durum satırı DOM'dan kalkar; bu yüzden önce geçiş beklenir, geçiş olmazsa hata metni raporlanır.
    await page.waitForURL(url => !url.pathname.startsWith("/login"), { timeout: 20_000 }).catch(async (error: unknown) => {
      await expect(page.locator("#login-auth-status")).not.toContainText(/hatalı|dolmuş|gönderilemedi/i);
      throw error;
    });
    await expectAuthenticated(page);
  });
});
