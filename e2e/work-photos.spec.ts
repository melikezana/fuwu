import { expect, test } from "./fixtures";
import { createTrustFixture, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase } from "./helpers";
import { snap } from "./snap";

/**
 * İş fotoğrafları (KVKK izinli):
 *  1. Müşteri izin vermeden usta fotoğraf çekemez (düğme yok; API 409).
 *  2. Müşteri aydınlatmayı okur, izin verir → usta başlangıç fotoğrafı çeker (2 sınırı), bitiş fotoğrafı çeker, not yazar.
 *  3. Müşteri bitişte fotoğrafları ve notu görür. Depoda EXIF'siz JPEG, satırda 30 gün sonu.
 *  4. Müşteri izni geri alır → fotoğraflar silinir.
 */
test("İş fotoğrafları: müşteri izni, usta 2+2 fotoğraf ve not, müşteri görür, izin geri alınınca silinir", async ({ browser }) => {
  test.setTimeout(240_000);
  skipUnlessLocalSupabase();
  const trust = await createTrustFixture();
  const admin = getTestAdminClient();
  const moved = await admin.from("commerce_orders").update({ status: "IN_PROGRESS", arrival_verified_at: new Date().toISOString() }).eq("id", trust.id).select("status").single();
  expect(moved.error).toBeNull(); expect(moved.data?.status).toBe("IN_PROGRESS");
  const site = { latitude: 40.9875, longitude: 29.0286, accuracy: 10 };
  const pCtx = await browser.newContext({ permissions: ["geolocation"], geolocation: site }), cCtx = await browser.newContext({ permissions: ["geolocation"], geolocation: site });
  // 16x16 PNG; sunucu bunu EXIF'siz JPEG'e çevirir.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAH0lEQVR4XmM8UaHBQApgIkUxCIxqIAaMhhIxgPahBACAnAGI48ql1AAAAABJRU5ErkJggg==", "base64");
  try {
    const p = await pCtx.newPage(), c = await cCtx.newPage();
    await loginWithEmailMagicLink(p, { email: trust.providerEmail, existingUserId: trust.ownerId, role: "provider", nextPath: `/orders/${trust.id}` });
    await loginWithEmailMagicLink(c, { email: trust.email, existingUserId: trust.customerId, nextPath: `/orders/${trust.id}` });
    const panel = (page: typeof p) => page.locator("section.order-work");

    // 1) İzin yok: usta fotoğraf çekemez; API de reddeder.
    await expect(panel(p)).toContainText("Müşteri henüz fotoğraf izni vermedi", { timeout: 45_000 });
    await expect(panel(p).locator('input[type="file"]')).toHaveCount(0);
    const denied = await p.request.post(`/api/commerce/orders/${trust.id}/photos`, { data: { action: "photo", phase: "start", photo: `data:image/png;base64,${png.toString("base64")}` } });
    expect(denied.status()).toBe(409);
    expect((await denied.json()).error).toBe("consent_required");

    // 2) Müşteri aydınlatmayı açar ve izin verir.
    await expect(panel(c)).toBeVisible({ timeout: 45_000 });
    await panel(c).getByText("Fotoğraflar nasıl korunur?").click();
    await expect(panel(c)).toContainText("30 gün sonra kendiliğinden silinir");
    await snap(c, "18_musteri_is_fotografi_aydinlatma");
    await panel(c).getByRole("button", { name: /izin veriyorum/ }).click();
    await expect(panel(c)).toContainText("Fotoğraf izni verdin", { timeout: 20_000 });
    const consent = await admin.from("order_work_log").select("photo_consent_at,photo_consent_by").eq("order_id", trust.id).single();
    expect(consent.data?.photo_consent_by).toBe(trust.customerId);

    // Usta: başlangıç fotoğrafı ×2, üçüncü yok; bitiş fotoğrafı; not.
    await p.reload();
    const upload = async (label: RegExp) => {
      await panel(p).locator(".order-work-capture").filter({ hasText: label }).locator('input[type="file"]').setInputFiles({ name: "is.png", mimeType: "image/png", buffer: png });
    };
    await upload(/Başlangıç fotoğrafı çek/);
    await expect(panel(p).getByRole("list", { name: "Başlangıç fotoğrafı" }).locator("img")).toHaveCount(1, { timeout: 30_000 });
    await upload(/İkinci başlangıç fotoğrafı/);
    await expect(panel(p).getByRole("list", { name: "Başlangıç fotoğrafı" }).locator("img")).toHaveCount(2, { timeout: 30_000 });
    await expect(panel(p).locator(".order-work-capture").filter({ hasText: /başlangıç/i })).toHaveCount(0);
    const third = await p.request.post(`/api/commerce/orders/${trust.id}/photos`, { data: { action: "photo", phase: "start", photo: `data:image/png;base64,${png.toString("base64")}` } });
    expect(third.status()).toBe(409);
    await upload(/Bitiş fotoğrafı çek/);
    await expect(panel(p).getByRole("list", { name: "Bitiş fotoğrafı" }).locator("img")).toHaveCount(1, { timeout: 30_000 });
    await panel(p).getByLabel("Tek cümle, ne yapıldı?").fill("Batarya değişti, sızıntı testi yapıldı");
    await panel(p).getByRole("button", { name: "Notu kaydet" }).click();
    await expect(panel(p)).toContainText("Not kaydedildi", { timeout: 20_000 });
    await snap(p, "19_usta_is_fotograflari_ve_not");

    // Depo: EXIF'siz JPEG, özel kova, 30 gün.
    const rows = await admin.from("order_work_photos").select("phase,storage_path,expires_at,created_at").eq("order_id", trust.id);
    expect(rows.data?.length).toBe(3);
    for (const row of rows.data ?? []) {
      expect(row.storage_path).toMatch(new RegExp(`^${trust.id}/(start|finish)-[0-9a-f]{8}\\.jpg$`));
      expect(Date.parse(row.expires_at) - Date.parse(row.created_at)).toBeGreaterThanOrEqual(29.9 * 86_400_000);
    }
    const file = await admin.storage.from("order-work-photos").download(rows.data![0].storage_path);
    expect(file.error).toBeNull();
    const bytes = Buffer.from(await file.data!.arrayBuffer());
    expect(bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff");
    expect(bytes.includes(Buffer.from("Exif"))).toBe(false);
    const anonymous = await c.request.get(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/order-work-photos/${rows.data![0].storage_path}`);
    expect(anonymous.status()).toBeGreaterThanOrEqual(400);

    // 3) Müşteri bitişte fotoğrafları ve notu görür.
    await c.reload();
    await expect(panel(c).getByRole("list", { name: "Bitiş fotoğrafı" }).locator("img")).toHaveCount(1, { timeout: 45_000 });
    await expect(panel(c)).toContainText("Batarya değişti, sızıntı testi yapıldı");
    await snap(c, "20_musteri_bitis_fotograflari_ve_not");

    // 4) İzin geri alınınca fotoğraflar silinir.
    c.once("dialog", dialog => dialog.accept());
    await panel(c).getByRole("button", { name: "İzni geri al" }).click();
    await expect(panel(c)).toContainText("İzni geri aldın; fotoğraflar silindi", { timeout: 20_000 });
    const gone = await admin.from("order_work_photos").select("id").eq("order_id", trust.id);
    expect(gone.data?.length ?? 0).toBe(0);
    const removed = await admin.storage.from("order-work-photos").download(rows.data![0].storage_path);
    expect(removed.error).not.toBeNull();
  } finally {
    await pCtx.close(); await cCtx.close();
  }
});
