import { expect, test } from "./fixtures";
import { createTrustFixture, findLatestEmailCode, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase } from "./helpers";
import { snap } from "./snap";

/**
 * Face ID yedek yolu: ustanın telefonu/tarayıcısı passkey açamıyor (headless Chromium'da platform doğrulayıcı yok —
 * canlıda WhatsApp/Instagram içi tarayıcı ya da ekran kilidi kapalı telefonla aynı durum).
 * Usta e-postasına gelen 6 haneli kodla kimliğini yeniden doğrular → sunucu 10 dk'lık cihaz onayı yazar → "Yola Çıktım" açılır
 * → canlı konum durumu görünür → müşteri "Ustan yola çıktı" bildirimini listede görür.
 */
test("usta Face ID açılmayan telefonda e-posta koduyla yola çıkar; konum durumu ve müşteri bildirimi görünür", async ({ browser }) => {
  test.setTimeout(240_000);
  skipUnlessLocalSupabase();
  const db = getTestAdminClient();
  const trust = await createTrustFixture();
  const site = { latitude: 40.9875, longitude: 29.0286, accuracy: 10 };
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
  const pCtx = await browser.newContext({ ...phone, permissions: ["geolocation"], geolocation: { ...site, latitude: site.latitude + 0.02 } });
  const cCtx = await browser.newContext({ ...phone, permissions: ["geolocation"], geolocation: site });
  try {
    const p = await pCtx.newPage(), c = await cCtx.newPage();
    await loginWithEmailMagicLink(p, { email: trust.providerEmail, existingUserId: trust.ownerId, role: "provider", nextPath: `/orders/${trust.id}` });
    await loginWithEmailMagicLink(c, { email: trust.email, existingUserId: trust.customerId, nextPath: `/orders/${trust.id}` });

    // Passkey yok + tarayıcı passkey açamıyor → yedek yol görünür, "Yola Çıktım" kapalı.
    const fallback = p.getByTestId("face-email-fallback");
    await expect(fallback).toBeVisible({ timeout: 45_000 });
    await expect(p.getByRole("button", { name: "Yola Çıktım", exact: true })).toBeDisabled();
    await fallback.scrollIntoViewIfNeeded().catch(() => undefined);
    await snap(p, "10_usta_faceid_yedek_yol");
    const requestedAt = Date.now();
    await p.getByTestId("face-email-send").click();
    await expect(fallback.getByRole("status")).toContainText("gönderildi", { timeout: 20_000 });
    let code = "";
    await expect.poll(async () => { code = await findLatestEmailCode(p, trust.providerEmail, requestedAt); return code; }, { timeout: 20_000 }).not.toBe("");
    await p.getByTestId("face-email-code").fill(code);
    await p.getByTestId("face-email-verify").click();
    await expect(p.getByRole("status").filter({ hasText: "Doğrulandı: E-posta kodu" })).toBeVisible({ timeout: 30_000 });
    await expect(p.getByRole("button", { name: "Yola Çıktım", exact: true })).toBeEnabled();
    await snap(p, "11_usta_eposta_koduyla_dogrulandi");

    // Yedek yol denetim kaydına ayrı eylemle düşer; onay method='email' ve ustanın hesabıyla yazılmıştır.
    const row = await db.from("order_depart_verifications" as never).select("method,user_id,passkey_id").eq("order_id" as never, trust.id as never).maybeSingle();
    expect((row.data as { method?: string; user_id?: string; passkey_id?: string | null } | null)?.method).toBe("email");
    expect((row.data as { user_id?: string } | null)?.user_id).toBe(trust.ownerId);
    const audit = await db.from("audit_logs").select("action").eq("entity_id", trust.id).eq("action", "trust.face.depart.email");
    expect(audit.data?.length ?? 0).toBeGreaterThan(0);

    // Yola çıkış: onay tek kullanımlık tüketilir; usta kendi konum durumunu görür; müşteri bildirimi listede görür.
    await p.getByRole("button", { name: "Yola Çıktım", exact: true }).click();
    await expect(p.getByRole("heading", { level: 1 })).toContainText("Ustan yola çıktı", { timeout: 45_000 });
    await expect(p.getByTestId("provider-location-status")).toBeVisible({ timeout: 30_000 });
    await p.getByTestId("provider-location-status").scrollIntoViewIfNeeded().catch(() => undefined);
    await snap(p, "12_usta_yolda_konum_durumu");
    await c.reload();
    await expect(c.getByRole("heading", { level: 1 })).toContainText("Ustan yola çıktı", { timeout: 45_000 });
    await snap(c, "13_musteri_usta_yolda_canli_harita");
    await expect.poll(async () => (await db.from("order_depart_verifications" as never).select("consumed_at").eq("order_id" as never, trust.id as never).maybeSingle()).data, { timeout: 15_000 }).toMatchObject({ consumed_at: expect.any(String) });
    await c.goto("/account/notifications");
    await expect(c.getByText("Ustan yola çıktı").locator("visible=true").first()).toBeVisible({ timeout: 30_000 });
  } finally {
    await Promise.all([pCtx.close(), cCtx.close()]);
  }
});
