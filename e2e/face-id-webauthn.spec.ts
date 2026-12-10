import { expect, test } from "./fixtures";
import { createCommerceFixture, ensureTestUserRole, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";

// Gerçek Face ID yolu (veritabanına elle kayıt yok): tarayıcının sanal doğrulayıcısı, kullanıcı doğrulamalı bir platform
// anahtarı gibi davranır (iPhone'da Face ID, Android'de parmak izi). Usta telefonunu profiline ekler, yola çıkar, kapıda
// Face ID onayı verir; sunucu kayıt ve onay imzalarını gerçekten doğrular. Müşterinin konumu kapalıyken "Usta yanımda"
// ile kodu açar; usta o kodla işe başlar. WebAuthn alan adı ister (IP olmaz): usta tarafı uygulamayı localhost'tan açar.
test("Face ID (gerçek WebAuthn) + konumsuz kapı kodu: usta kaydolur, doğrular, kodla işe başlar", async ({ browser, baseURL }) => {
 test.setTimeout(240_000);
 skipUnlessLocalSupabase();
 const local = baseURL!.replace("127.0.0.1", "localhost");
 const providerEmail = uniqueE2EEmail("faceid-provider"), customerEmail = uniqueE2EEmail("faceid-customer");
 const owner = await ensureTestUserRole(providerEmail, "provider"), customerId = await ensureTestUserRole(customerEmail, "customer");
 const prepared = await createCommerceFixture(owner), db = getTestAdminClient(), id = crypto.randomUUID();
 const inserted = await db.from("commerce_orders").insert({ id, customer_id: customerId, provider_id: prepared.provider.id, offering_id: prepared.offeringId, service_name: "E2E Synthetic Face Appointment", scope: "E2E synthetic service scope", provider_name: prepared.provider.name, district_id: prepared.districtId, district_name: "E2E District", address: "E2E isolated synthetic address 12", starts_at: new Date(Date.now() - 5 * 60000).toISOString(), ends_at: new Date(Date.now() + 55 * 60000).toISOString(), total_minor: 85000, commission_minor: 8500, provider_gross_minor: 76500, status: "CONFIRMED", payment_status: "UNPAID", payment_method: "PAY_AT_DOOR", expires_at: new Date(Date.now() + 3600000).toISOString(), idempotency_key: crypto.randomUUID() });
 expect(inserted.error).toBeNull();
 const status = async () => (await db.from("commerce_orders").select("status").eq("id", id).single()).data?.status;

 const providerContext = await browser.newContext({ baseURL: local }), customerContext = await browser.newContext();
 try {
  const p = await providerContext.newPage(), c = await customerContext.newPage();
  const cdp = await providerContext.newCDPSession(p);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });

  // 1) Usta telefonunu ekler (Face ID kaydı).
  await loginWithEmailMagicLink(p, { email: providerEmail, existingUserId: owner, role: "provider", nextPath: "/provider-dashboard/profile#face-id" });
  await p.getByLabel("Bu telefonun adı").fill("E2E iPhone");
  await p.getByRole("button", { name: "Bu telefonu ekle" }).click();
  await expect(p.getByText("E2E iPhone eklendi", { exact: false })).toBeVisible({ timeout: 30_000 });
  const devices = await db.from("provider_passkeys").select("id,label").eq("provider_id", prepared.provider.id).is("revoked_at", null);
  expect(devices.data?.map(d => d.label)).toContain("E2E iPhone");

  // 2) Yola çıkar ve kapıda Face ID onayı verir (sunucu imzayı doğrular).
  await p.goto(`/orders/${id}`);
  await p.getByRole("button", { name: "Yola Çıktım", exact: true }).click({ timeout: 45_000 });
  await expect.poll(status, { timeout: 30_000 }).toBe("PROVIDER_ON_THE_WAY");
  await p.getByRole("button", { name: "Face ID ile doğrula", exact: true }).click({ timeout: 30_000 });
  await expect(p.getByRole("status").filter({ hasText: "Doğrulandı: E2E iPhone" })).toBeVisible({ timeout: 30_000 });
  expect((await db.from("order_start_verifications").select("order_id").eq("order_id", id)).data?.length).toBe(1);

  // 3) Müşterinin konumu kapalı: "Usta yanımda, kodu göster" ile kodu açar.
  await loginWithEmailMagicLink(c, { email: customerEmail, existingUserId: customerId, nextPath: `/orders/${id}` });
  c.on("dialog", dialog => void dialog.accept());
  await c.getByText("Konum çalışmıyor mu?", { exact: true }).click({ timeout: 30_000 });
  await c.getByRole("button", { name: "Usta yanımda, kodu göster", exact: true }).click();
  const doorCode = c.getByLabel("Kapı kodun");
  await expect(doorCode).toHaveText(/^\d{6}$/, { timeout: 20_000 });
  const code = (await doorCode.textContent()) || "";

  // 4) Usta kodu girer ve işe başlar (konum yan yana değil; müşteri beyanı + Face ID + kod).
  await p.reload();
  await p.getByLabel("Müşterinin altı haneli kapı kodu").fill(code, { timeout: 30_000 });
  await p.getByRole("button", { name: "Hizmete Başladım", exact: true }).click();
  await expect(p.getByRole("heading", { name: "Hizmet devam ediyor", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(status, { timeout: 15_000 }).toBe("IN_PROGRESS");
  const audit = await db.from("audit_logs").select("action").eq("entity_id", id).eq("action", "trust.presence.customer_attested");
  expect(audit.data?.length).toBe(1);
 } finally { await providerContext.close(); await customerContext.close(); }
});
