import { expect, test } from "./fixtures";
import { getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";

/**
 * Gerçek bir ustanın izlediği yol: "Usta Ol" → giriş → Fuwi sohbetinde meslek, ilçe, ad, telefon → aydınlatma onayı →
 * "Başvurun alındı" → belge kartı. Ardından admin başvuruyu listede görür ve kurucu bildirimi düşer.
 * SMS yerelde gönderilemediğinden kod beklenmez (ekip arayarak doğrular); canlıda Netgsm açılınca kod adımı devreye girer.
 */
test("Fuwi usta başvurusu: sohbetten uçtan uca, admin listesinde ve kurucu bildiriminde görünür", async ({ browser }) => {
  test.setTimeout(240_000);
  skipUnlessLocalSupabase();
  const db = getTestAdminClient();
  const ustaEmail = uniqueE2EEmail("fuwi-usta"), adminEmail = uniqueE2EEmail("fuwi-admin");
  // Aynı iş içinde seri ve iki işçili koşu aynı veritabanını paylaşır: numara her koşuda benzersiz (aksi hâlde "başka hesaba bağlı").
  const phone = `0532${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  const uCtx = await browser.newContext(), aCtx = await browser.newContext();
  try {
    const u = await uCtx.newPage(), a = await aCtx.newPage();
    const apiFailures: string[] = [];
    u.on("response", r => { if (r.url().includes("/api/") && r.status() >= 500) apiFailures.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await loginWithEmailMagicLink(a, { email: adminEmail, role: "admin", nextPath: "/admin" });
    // Giriş yapmadan "Usta Ol": Fuwi önce giriş ister; giriş sonrası aynı yere döner.
    await u.goto("/usta");
    await expect(u.getByRole("link", { name: "Giriş yap", exact: true })).toBeVisible({ timeout: 30_000 });
    await loginWithEmailMagicLink(u, { email: ustaEmail, nextPath: "/?fuwi=usta" });
    await expect(u.getByText("Hangi işi yapıyorsun?")).toBeVisible({ timeout: 45_000 });
    const options = u.locator(".fuwi-options button");
    await expect(options.first()).toBeVisible({ timeout: 30_000 });
    await options.first().click();
    await expect(u.getByText("Hangi ilçede çalışıyorsun?")).toBeVisible({ timeout: 30_000 });
    await expect(u.locator(".fuwi-options button").first()).toBeVisible({ timeout: 30_000 });
    await u.locator(".fuwi-options button").first().click();
    await expect(u.getByText("Adın soyadın?")).toBeVisible({ timeout: 30_000 });
    const input = u.locator("#fuwi-input");
    await input.fill("E2E Sentetik Usta");
    await input.press("Enter");
    await expect(u.getByText("Cep telefonun?")).toBeVisible({ timeout: 30_000 });
    // Kod istenirse (yerel SMS açıksa) ya da SMS yoksa doğrudan onay: iki yolda da aydınlatma düğmesi gelir.
    const consent = u.getByRole("button", { name: "Okudum, başvurumu gönder" });
    const codeAsked = u.getByText("6 haneli bir kod gönderdim");
    // İki işçili koşuda giriş alanı yeniden bağlanabilir (Fast Refresh): telefon, cevap gelene kadar en fazla üç kez yazılır.
    const transcript = async () => (await u.getByRole("log").allInnerTexts()).join(" | ").slice(-600);
    try {
      await expect(async () => {
        if (await consent.or(codeAsked).isVisible()) return;
        await input.fill(phone);
        await input.press("Enter");
        await expect(consent.or(codeAsked)).toBeVisible({ timeout: 15_000 });
      }).toPass({ timeout: 60_000, intervals: [1_000] });
    } catch (error) {
      throw new Error(`Telefon adımından sonra onay gelmedi. Sohbet: ${await transcript()} | API: ${apiFailures.join(", ") || "-"}`, { cause: error });
    }
    if (await codeAsked.isVisible()) {
      // Yerel GoTrue test OTP'si (config.toml auth.sms.test_otp): kod adımı da arayüzden geçilir.
      await input.fill("123456");
      await input.press("Enter");
      await expect(u.getByText("Telefonun doğrulandı.").or(consent)).toBeVisible({ timeout: 30_000 });
    }
    await expect(consent).toBeVisible({ timeout: 45_000 });
    await consent.click();
    await expect(u.getByText(/Başvurun alındı/).first()).toBeVisible({ timeout: 45_000 });
    await expect(u.getByText(/Belgelerini yükle/).first()).toBeVisible({ timeout: 30_000 });
    expect(apiFailures, "usta yolunda sunucu hatası yok").toEqual([]);

    // Veritabanı: başvuru bekliyor; adminlere bildirim yazıldı.
    const { data: user } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const ustaUser = user.users.find(x => x.email === ustaEmail);
    expect(ustaUser).toBeTruthy();
    const application = await db.from("provider_applications").select("id,status,full_name").eq("user_id", ustaUser!.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    expect(application.error).toBeNull();
    expect(application.data?.status).toBe("pending");
    expect(application.data?.full_name).toBe("E2E Sentetik Usta");
    await expect.poll(async () => (await db.from("notifications").select("id").eq("event", "admin_new_application").eq("entity_id", application.data!.id)).data?.length ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);

    // Admin başvuruyu görür ve dosyasını açar.
    await a.goto("/admin/provider-applications");
    // Liste masaüstünde tablo, mobilde kart çizer; görünür olan eşleşme alınır.
    await expect(a.getByText("E2E Sentetik Usta").locator("visible=true").first()).toBeVisible({ timeout: 30_000 });
    await a.goto(`/admin/provider-applications/${application.data!.id}`);
    await expect(a.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 30_000 });
    await a.goto("/account/notifications");
    await expect(a.getByText("Yeni usta başvurusu").locator("visible=true").first()).toBeVisible({ timeout: 30_000 });
  } finally {
    await Promise.all([uCtx.close(), aCtx.close()]);
  }
});
