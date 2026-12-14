import { expect, test } from "./fixtures";
import { confirmApplicationPhone, ensureTestUserRole, setCheckboxReliably, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail, uniqueE2EPhone } from "./helpers";

test.describe("provider application flow", () => {
  test("authenticated user submits provider application", async ({ page }) => {
    skipUnlessLocalSupabase();
    const phone = await uniqueE2EPhone();
    const email = uniqueE2EEmail("provider"), uid = await ensureTestUserRole(email, "customer");
    const admin = getTestAdminClient();
    const fixture = await admin.auth.admin.updateUserById(uid, { phone: phone!, phone_confirm: true });
    expect(fixture.error).toBeNull();
    await loginWithEmailMagicLink(page, { email });
    await page.goto("/provider-application");
    const form=page.getByRole("form", { name: "FUWU Partner başvurusu", exact: true });
    await expect(form).toBeVisible();
    await expect(form.getByRole("button",{name:"Başvurumu gönder",exact:true})).toBeEnabled();

    await form.getByRole('textbox',{name:'Ad soyad',exact:true}).fill("E2E Usta");
    await form.getByRole('combobox',{name:'Hizmet kategorisi',exact:true}).selectOption({ index: 1 });
    await form.getByRole('combobox',{name:'Çalışma ilçesi',exact:true}).selectOption({ index: 1 });
    await form
      .locator('input[name="phone"]')
      .fill(phone!);
    await expect(page.locator('input[name="experienceYears"]')).toHaveCount(0);
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
    // İki işçili koşuda geliştirme sunucusu formu yeniden bağlayabilir ve "doğrulandı" durumu sıfırlanır
    // (diğer işçinin tetiklediği derleme). Doğrulama ve gönderim yeniden çözülen formda tekrar denenir;
    // kayıt yine de tam olarak bir kez oluşmalıdır.
    const applications = async () => (await admin.from("provider_applications").select("id").eq("user_id", uid)).data?.length ?? 0;
    await expect(async () => {
      if (await applications() === 0) {
        await confirmApplicationPhone(form);
        await setCheckboxReliably(form.getByRole('checkbox',{name:'Başvuru aydınlatma metnini okudum, bilgi edindim.',exact:true}),true);
        await form.getByRole("button", { name: "Başvurumu gönder", exact: true }).click({ timeout: 5_000 });
      }
      await expect.poll(applications, { timeout: 15_000 }).toBe(1);
    }).toPass({ timeout: 60_000 }).catch(async error => {
      const alerts = await page.getByRole("alert").allTextContents().catch(() => []);
      throw new Error(`Başvuru kaydı oluşmadı. Ekrandaki uyarı: ${alerts.join(" | ") || "yok"}\n${(error as Error).message}`);
    });
    const saved = await admin.from("provider_applications").select("privacy_notice_version,privacy_notice_acknowledged_at").eq("user_id", uid).single();
    expect(saved.data?.privacy_notice_version).toBe("aydinlatma-usta-2026-11-13");
    expect(saved.data?.privacy_notice_acknowledged_at).not.toBeNull();
  });
});
