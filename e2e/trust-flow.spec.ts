import { expect, test } from "./fixtures";
import { getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, createCommerceFixture, ensureTestUserRole, uniqueE2EEmail } from "./helpers";
// Prepared synthetic appointment, isolated allowlisted Supabase only. Never select an arbitrary order.
// Martı TAG kalıbı: kapı kodu ve başlangıç iki tarafın konumu yan yanayken, bitiş iş yerinde onaylanır; usta işe Face ID ile başlar.
test("FUWU Güvence: two-sided location, provider Face ID, door code, completion report and customer confirmation", async ({ browser }) => {
 test.setTimeout(240_000); // Geliştirme sunucusu sayfaları ilk açılışta derler; adım başına süre aşağıda ayrıca sınırlıdır.
 skipUnlessLocalSupabase();
 const customer=uniqueE2EEmail("trust-customer"), provider=uniqueE2EEmail("trust-provider");
 const customerId=await ensureTestUserRole(customer,"customer"), owner=await ensureTestUserRole(provider,"provider");
 const prepared=await createCommerceFixture(owner), id=crypto.randomUUID(), db=getTestAdminClient();
 const insert=await db.from("commerce_orders").insert({id,customer_id:customerId,provider_id:prepared.provider.id,offering_id:prepared.offeringId,service_name:"E2E Synthetic Trust Appointment",scope:"E2E synthetic service scope",provider_name:prepared.provider.name,district_id:prepared.districtId,district_name:"E2E District",address:"E2E isolated synthetic address 10",starts_at:new Date(Date.now()-5*60000).toISOString(),ends_at:new Date(Date.now()+55*60000).toISOString(),total_minor:85000,commission_minor:8500,provider_gross_minor:76500,status:"CONFIRMED",payment_status:"PAID",expires_at:new Date(Date.now()+3600000).toISOString(),idempotency_key:crypto.randomUUID()});
 expect(insert.error).toBeNull();
 const fixture = await db.from("commerce_orders").select("id,customer_id,provider_id,service_name,provider_name,status,starts_at").eq("id", id!).single();
 expect(fixture.error).toBeNull(); expect(fixture.data?.service_name).toMatch(/^E2E /); expect(fixture.data?.provider_name).toMatch(/^E2E /);
 expect(fixture.data?.status).toBe("CONFIRMED"); expect(Math.abs(Date.parse(fixture.data!.starts_at) - Date.now())).toBeLessThan(3600000);
 const providerUser = await db.from("providers").select("user_id").eq("id", fixture.data!.provider_id).single(); expect(providerUser.error).toBeNull(); expect(providerUser.data?.user_id).toBeTruthy();
 // İki taraf da konum izni verir; usta müşterinin ~20 m yakınında (sınır 200 m).
 const site = { latitude: 40.9875, longitude: 29.0286, accuracy: 10 };
 const customerContext = await browser.newContext({ permissions: ["geolocation"], geolocation: site }), providerContext = await browser.newContext({ permissions: ["geolocation"], geolocation: { ...site, latitude: site.latitude + 0.0002 } });
 try {
  const c = await customerContext.newPage(), p = await providerContext.newPage();
  // Teşhis: başarısız olursa API hatalarını ve ekrandaki uyarıları hata mesajına ekle.
  const apiFailures: string[] = [];
  for (const [who, page] of [["customer", c], ["provider", p]] as const) page.on("response", response => { if (response.url().includes("/api/") && response.status() >= 400) void response.text().then(body => apiFailures.push(`${who} ${response.request().method()} ${new URL(response.url()).pathname} ${response.status()} ${body.slice(0, 120)}`), () => {}); });
  const explain = async (step: string, check: () => Promise<void>) => { try { await check(); } catch (error) { const alerts = [...await p.getByRole("alert").allTextContents(), ...await c.getByRole("alert").allTextContents()].join(" | "); const order = await db.from("commerce_orders").select("status").eq("id", id!).single(); throw new Error(`${step}: ${(error as Error).message.split("\n")[0]} · status=${order.data?.status} · alerts=${alerts} · api=${apiFailures.slice(-8).join(" || ")}`); } };
  await loginWithEmailMagicLink(c, { email: customer!, existingUserId: fixture.data!.customer_id, nextPath: `/orders/${id}` });
  await loginWithEmailMagicLink(p, { email: provider!, existingUserId: providerUser.data!.user_id!, role: "provider", nextPath: `/orders/${id}` });
  // Usta Face ID: profilde kayıtlı telefonla verilen onay (WebAuthn, 127.0.0.1'de çalışmadığı için kayıt doğrudan eklenir).
  const passkey = await db.from("provider_passkeys").insert({ provider_id: fixture.data!.provider_id, credential_id: `e2e-credential-${id.replaceAll("-", "")}`, public_key: "pQECAyYgASFYIAAAAAAAAAAAAAAA", label: "E2E Telefon", created_by: providerUser.data!.user_id }).select("id").single();
  expect(passkey.error).toBeNull();
  // Yola çıkmadan önce de Face ID gerekir (Martı TAG kalıbı); onay yokken düğme kapalıdır.
  await explain("departure needs face", () => expect(p.getByRole("button", { name: "Yola Çıktım", exact: true })).toBeDisabled({ timeout: 45_000 }));
  const departOk = await db.from("order_depart_verifications" as never).insert({ order_id: id, passkey_id: passkey.data!.id } as never);
  expect(departOk.error).toBeNull();
  await p.reload(); await explain("departure face verified", () => expect(p.getByRole("status").filter({ hasText: "Doğrulandı: E2E Telefon" })).toBeVisible({ timeout: 30_000 }));
  await explain("on the way", () => p.getByRole("button", { name: "Yola Çıktım", exact: true }).click({ timeout: 45_000 }));
  await explain("on the way status", () => expect.poll(async () => (await db.from("commerce_orders").select("status").eq("id", id!).single()).data?.status, { timeout: 30_000 }).toBe("PROVIDER_ON_THE_WAY"));
  const faceOk = await db.from("order_start_verifications").insert({ order_id: id, passkey_id: passkey.data!.id });
  expect(faceOk.error).toBeNull();
  await p.reload(); await explain("face verified", () => expect(p.getByRole("status").filter({ hasText: "Doğrulandı: E2E Telefon" })).toBeVisible({ timeout: 30_000 }));
  await c.reload();
  // İki taraf da konumunu açar (izin önceden verildiyse kendiliğinden açılır); yan yana gelince kapı kodu müşteride belirir.
  for (const page of [p, c]) {
   // İki işçili koşuda konum paneli yeniden bağlanabilir: düğme görünür durumdayken yeniden çözülerek tıklanır.
   const open = page.getByRole("button", { name: "Konumumu aç", exact: true });
   await expect(async () => {
    if (await open.isVisible()) await open.click({ timeout: 3_000 });
   }).toPass({ timeout: 30_000 });
  }
  const panel = (page: typeof c) => page.locator(".commerce-code").filter({ hasText: "Konum doğrulaması" });
  await explain("customer location panel", () => expect(panel(c)).toContainText("Usta yanında", { timeout: 40_000 }));
  await explain("provider location panel", () => expect(panel(p)).toContainText("Müşteri yanında", { timeout: 40_000 }));
  expect((await db.from("order_presence").select("side").eq("order_id", id!)).data?.length).toBe(2);
  const doorCode = c.getByLabel("Kapı kodun"), show = c.getByRole("button", { name: "Kodu şimdi göster", exact: true });
  await explain("door code", async () => {
   await expect(doorCode.or(show)).toBeVisible({ timeout: 20_000 });
   if (!(await doorCode.isVisible())) await show.click({ timeout: 15_000 });
   await expect(doorCode).toHaveText(/^\d{6}$/, { timeout: 20_000 });
  });
  const code = (await doorCode.textContent()) || ""; expect(code).toMatch(/^\d{6}$/);
  await explain("enter code", async () => { await p.getByLabel("Müşterinin altı haneli kapı kodu").fill(code, { timeout: 15_000 }); await p.getByRole("button", { name: "Hizmete Başladım", exact: true }).click({ timeout: 15_000 }); });
  await explain("start", () => expect(p.getByRole("heading", { name: "Hizmet devam ediyor", exact: true })).toBeVisible({ timeout: 30_000 }));
  await explain("complete click", () => p.getByRole("button", { name: "Hizmeti Tamamla", exact: true }).click({ timeout: 30_000 }));
  await explain("provider completion", () => expect(p.getByRole("heading", { name: "Müşteri onayı bekleniyor", exact: true })).toBeVisible({ timeout: 30_000 }));
  const pending = await db.from("commerce_orders").select("status,customer_confirmed_at").eq("id", id!).single(); expect(pending.data?.status).toBe("IN_PROGRESS"); expect(pending.data?.customer_confirmed_at).toBeNull();
  await c.reload(); await explain("confirm click", () => c.getByRole("button", { name: "Hizmeti Onayla", exact: true }).click({ timeout: 30_000 }));
  await explain("customer confirmation", () => expect(c.getByRole("heading", { name: "Hizmet tamamlandı", exact: true }).first()).toBeVisible({ timeout: 30_000 }));
  const confirmed = await db.from("commerce_orders").select("status,customer_confirmed_at").eq("id", id!).single(); expect(confirmed.data?.status).toBe("COMPLETED"); expect(confirmed.data?.customer_confirmed_at).not.toBeNull();
 } finally { await customerContext.close(); await providerContext.close(); }
});
