import { expect, test } from "./fixtures";
import { createTrustFixture, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase } from "./helpers";
import { snap } from "./snap";

/**
 * Kapıda ek iş + Fuwi kontrolü (modelsiz ortamda kurallar çalışır):
 *  1. Usta ev hizmeti dışı kalem yazar ("Araba lastik değişimi") → sunucu reddeder, kayıt oluşmaz.
 *  2. Usta sipariş tutarını aşan ek iş önerir (fotoğraflı) → kaydedilir, flagged, müşteri Fuwi uyarısını ve fotoğrafı görür,
 *     yine de karar müşterinin: reddeder, tutar değişmez.
 *  3. Usta makul ek iş önerir → müşteri onaylar, kapıda ödenecek tutar artar.
 */
test("Fuwi ek iş kontrolü: kapsam dışı reddedilir, yüksek fiyat uyarılır, karar müşterinin", async ({ browser }) => {
  test.setTimeout(240_000);
  skipUnlessLocalSupabase();
  const trust = await createTrustFixture();
  const admin = getTestAdminClient();
  // Ödeme yöntemi fiyat anlık görüntüsüyle birlikte değişmezdir (immutable_order_price); yalnızca durum ilerletilir.
  const moved = await admin.from("commerce_orders").update({ status: "IN_PROGRESS", arrival_verified_at: new Date().toISOString() }).eq("id", trust.id).select("status").single();
  expect(moved.error).toBeNull(); expect(moved.data?.status).toBe("IN_PROGRESS");
  // Usta tarafında LocationGate: iş sürerken konum izni şart; iki taraf da iş adresinde.
  const site = { latitude: 40.9875, longitude: 29.0286, accuracy: 10 };
  const pCtx = await browser.newContext({ permissions: ["geolocation"], geolocation: site }), cCtx = await browser.newContext({ permissions: ["geolocation"], geolocation: site });
  try {
    const p = await pCtx.newPage(), c = await cCtx.newPage();
    await loginWithEmailMagicLink(p, { email: trust.providerEmail, existingUserId: trust.ownerId, role: "provider", nextPath: `/orders/${trust.id}` });
    await loginWithEmailMagicLink(c, { email: trust.email, existingUserId: trust.customerId, nextPath: `/orders/${trust.id}` });

    const openCustom = async () => {
      await p.getByRole("button", { name: "Ek iş ekle" }).click({ timeout: 45_000 });
      const toCustom = p.getByRole("button", { name: "Listede yok, kendim yazayım" });
      if (await toCustom.isVisible().catch(() => false)) await toCustom.click();
      await expect(p.getByLabel("Ne yapılacak?")).toBeVisible();
    };

    // 1) Kapsam dışı kalem: sunucu reddeder.
    await openCustom();
    await p.getByLabel("Ne yapılacak?").fill("Araba lastik değişimi");
    await p.getByLabel("Birim fiyat (TL)").fill("900");
    await p.getByRole("button", { name: /Müşteri onayına sun/ }).click();
    await expect(p.getByRole("status").filter({ hasText: "ev hizmeti kapsamında değil" })).toBeVisible({ timeout: 20_000 });
    const none = await admin.from("order_scope_changes").select("id").eq("order_id", trust.id);
    expect(none.data?.length ?? 0).toBe(0);
    await snap(p, "14_usta_kapsam_disi_ek_is_reddi");

    // 2) Yüksek fiyat + fotoğraf: kaydedilir, işaretlenir, müşteri uyarı görür ve reddeder.
    await p.getByLabel("Ne yapılacak?").fill("Gömme rezervuar iç takım değişimi");
    await p.getByLabel("Birim fiyat (TL)").fill("2400");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAH0lEQVR4XmM8UaHBQApgIkUxCIxqIAaMhhIxgPahBACAnAGI48ql1AAAAABJRU5ErkJggg==", "base64");
    await p.locator('.order-extras-photo input[type="file"]').setInputFiles({ name: "rezervuar.png", mimeType: "image/png", buffer: png });
    await expect(p.getByAltText("Seçilen ek iş fotoğrafı")).toBeVisible();
    await p.getByRole("button", { name: /Müşteri onayına sun/ }).click();
    await expect(p.locator(".order-extras-review.is-flagged")).toBeVisible({ timeout: 30_000 });
    const flagged = await admin.from("order_scope_changes").select("flagged,ai_review,photo_path,status").eq("order_id", trust.id).single();
    expect(flagged.data?.flagged).toBe(true);
    expect((flagged.data?.ai_review as { verdict?: string } | null)?.verdict).toBe("high");
    expect(flagged.data?.photo_path).toMatch(new RegExp(`^${trust.id}/`));
    await snap(p, "15_usta_ek_is_fuwi_yuksek_uyarisi");

    await c.reload();
    const warning = c.locator(".order-extras-review.is-flagged");
    await expect(warning).toBeVisible({ timeout: 30_000 });
    await expect(warning).toContainText("yüksek");
    await expect(warning.locator("img")).toBeVisible();
    await snap(c, "16_musteri_ek_is_fuwi_uyarisi_fotografli");
    await c.getByRole("button", { name: "Reddet" }).click();
    await expect(c.getByText("Onaylanmadı")).toBeVisible({ timeout: 20_000 });
    await expect(c.locator(".order-extras-total .is-total")).toContainText("850");

    // 3) Makul ek iş: müşteri onaylar, tutar artar.
    await p.reload();
    await openCustom();
    await p.getByLabel("Ne yapılacak?").fill("Sifon değişimi (parça dahil)");
    await p.getByLabel("Birim fiyat (TL)").fill("350");
    await p.getByRole("button", { name: /Müşteri onayına sun/ }).click();
    await expect(p.getByText("Müşteri onayı bekleniyor").first()).toBeVisible({ timeout: 30_000 });
    await c.reload();
    await c.getByRole("button", { name: /^Onayla · \+/ }).click();
    await expect(c.locator(".order-extras-total .is-total")).toContainText("1.200", { timeout: 20_000 });
    const accepted = await admin.from("order_scope_changes").select("extra_minor").eq("order_id", trust.id).eq("status", "accepted");
    expect((accepted.data ?? []).reduce((sum, row) => sum + Number(row.extra_minor), 0)).toBe(35_000);
    await snap(c, "17_musteri_ek_is_onaylandi_tutar");
  } finally {
    await pCtx.close(); await cCtx.close();
  }
});
