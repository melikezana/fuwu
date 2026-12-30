import { expect, test } from "./fixtures";
import { createCommerceFixture, ensureTestUserRole, getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, uniqueE2EEmail } from "./helpers";

// Ekip (çırak / kalfa) üçlemesi, gerçek WebAuthn ile: usta ekip sayfasından davet bağlantısı üretir; çırak kendi hesabıyla
// katılır ve kendi telefonunu (sanal doğrulayıcı) Face ID olarak kaydeder; usta siparişte "Bu işe kim gidecek?" diye
// çırağı seçer; müşteri gelecek kişinin adını ve bildirimini görür; çırak yola çıkarken ve kapıda kendi Face ID'siyle
// doğrular, müşterinin kodunu girip işe başlar. Ücret ve hak ediş çırağa görünmez.
test("Ekip: davet → katılım → çırağın Face ID'si → atama → müşteri görür → çırak kapıda doğrular ve başlar", async ({ browser, baseURL }) => {
 test.setTimeout(480_000);
 skipUnlessLocalSupabase();
 const local = baseURL!.replace("127.0.0.1", "localhost");
 const ownerEmail = uniqueE2EEmail("crew-owner"), crewEmail = uniqueE2EEmail("crew-member"), customerEmail = uniqueE2EEmail("crew-customer");
 const owner = await ensureTestUserRole(ownerEmail, "provider"), crewUser = await ensureTestUserRole(crewEmail, "customer"), customerId = await ensureTestUserRole(customerEmail, "customer");
 const prepared = await createCommerceFixture(owner), db = getTestAdminClient(), id = crypto.randomUUID();
 const inserted = await db.from("commerce_orders").insert({ id, customer_id: customerId, provider_id: prepared.provider.id, offering_id: prepared.offeringId, service_name: "E2E Synthetic Crew Appointment", scope: "E2E synthetic service scope", provider_name: prepared.provider.name, district_id: prepared.districtId, district_name: "E2E District", address: "E2E isolated synthetic address 12", starts_at: new Date(Date.now() - 5 * 60000).toISOString(), ends_at: new Date(Date.now() + 55 * 60000).toISOString(), total_minor: 85000, commission_minor: 8500, provider_gross_minor: 76500, status: "CONFIRMED", payment_status: "UNPAID", payment_method: "PAY_AT_DOOR", expires_at: new Date(Date.now() + 3600000).toISOString(), idempotency_key: crypto.randomUUID() });
 expect(inserted.error).toBeNull();
 const status = async () => (await db.from("commerce_orders").select("status").eq("id", id).single()).data?.status;
 const memberName = "E2E Çırak Ali";

 const ownerContext = await browser.newContext({ baseURL: local });
 const crewContext = await browser.newContext({ baseURL: local, permissions: ["geolocation"], geolocation: { latitude: 40.9875, longitude: 29.0286, accuracy: 10 } });
 const customerContext = await browser.newContext();
 const step = { timeout: 60_000 };
 try {
  const o = await ownerContext.newPage();
  let inviteLink = "";
  await test.step("usta ekip sayfasından davet bağlantısı üretir", async () => {
   await loginWithEmailMagicLink(o, { email: ownerEmail, existingUserId: owner, role: "provider", nextPath: "/provider-dashboard/team" });
   await expect(o.getByRole("heading", { name: "Ekibim (çırak / kalfa)" })).toBeVisible(step);
   await expect(o.getByText("Ekip yükleniyor…")).toHaveCount(0, step);
   await o.getByLabel("Ekibe eklenecek kişinin adı").fill(memberName);
   await o.getByRole("button", { name: "Davet bağlantısı oluştur" }).click(step);
   const link = o.getByLabel("Davet bağlantısı");
   await expect(link).toHaveValue(/\/ekip\?davet=/, step);
   inviteLink = await link.inputValue();
   await expect(o.getByText("Davet gönderildi · katılması bekleniyor")).toBeVisible(step);
   // Ham davet bağlantısı veritabanında yoktur; yalnızca özeti (SHA-256) durur.
   const rows = await db.from("provider_team_members" as never).select("invite_hash,status").eq("provider_id" as never, prepared.provider.id as never);
   const row = (rows.data as unknown as { invite_hash: string; status: string }[] | null)?.[0];
   expect(row?.status).toBe("invited");
   expect(row?.invite_hash).toMatch(/^[0-9a-f]{64}$/);
   expect(inviteLink).not.toContain(row!.invite_hash);
  });

  const m = await crewContext.newPage();
  const cdp = await crewContext.newCDPSession(m);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });

  await test.step("çırak davet bağlantısıyla katılır ve kendi telefonunu Face ID olarak ekler", async () => {
   const davetPath = new URL(inviteLink).pathname + new URL(inviteLink).search;
   await loginWithEmailMagicLink(m, { email: crewEmail, existingUserId: crewUser, nextPath: davetPath });
   await expect(m.getByRole("heading", { name: `${prepared.provider.name} seni ekibine ekledi` })).toBeVisible(step);
   // 18+ beyanı olmadan katılım düğmesi kapalıdır (reşit olmayan bağımsız iş alamaz).
   await expect(m.getByRole("button", { name: "Ekibe katıl" })).toBeDisabled(step);
   await m.getByRole("checkbox", { name: /18 yaşından büyüğüm/ }).check(step);
   await m.getByRole("button", { name: "Ekibe katıl" }).click(step);
   await expect(m.getByRole("heading", { name: `${prepared.provider.name} ekibi` })).toBeVisible(step);
   await expect(m.getByText("Cihazlar yükleniyor…")).toHaveCount(0, step);
   await m.bringToFront();
   const addButton = m.getByRole("button", { name: "Bu telefonu ekle" });
   await expect(async () => {
    await m.getByLabel("Bu telefonun adı").fill("E2E Çırak iPhone", { timeout: 5_000 });
    await expect(addButton).toBeEnabled({ timeout: 3_000 });
   }).toPass(step);
   await addButton.click(step);
   await expect(m.getByText("E2E Çırak iPhone eklendi", { exact: false })).toBeVisible(step);
   const keys = await db.from("provider_passkeys").select("label,member_id").eq("provider_id", prepared.provider.id).is("revoked_at", null);
   const crewKey = (keys.data as unknown as { label: string; member_id: string | null }[] | null)?.find(k => k.label === "E2E Çırak iPhone");
   expect(crewKey?.member_id).toBeTruthy();
   // Aynı bağlantı ikinci kez işe yaramaz (tek kullanımlık).
   const again = await crewContext.request.post(`${local}/api/provider/team`, { data: { action: "join", token: new URL(inviteLink).searchParams.get("davet") } });
   expect(again.ok()).toBe(false);
  });

  await test.step("usta işi çırağa atar; müşteri gelecek kişiyi görür, önce reddeder sonra onaylar; çırak ancak onaydan sonra işi görür", async () => {
   await o.goto(`/orders/${id}`, step);
   await expect(o.getByRole("heading", { name: "Bu işe kim gidecek?" })).toBeVisible(step);
   // Tesisat tehlikeli kategori: yetkinlik işaretlenmeden hiçbir üye tek başına gönderilemez (senaryo 7). Önce kapalı ve gerekçeli,
   // ana usta Ekip API'sinden üyeyi çırak + tesisat yetkin işaretleyince açılır.
   const option = o.getByRole("radio", { name: new RegExp(memberName) });
   await expect(option).toBeDisabled(step);
   await expect(o.getByText("Bu iş mesleki yeterlilik ister", { exact: false })).toBeVisible(step);
   const memberRow = await db.from("provider_team_members" as never).select("id").eq("provider_id" as never, prepared.provider.id as never).eq("display_name" as never, memberName as never).single();
   const memberId = (memberRow.data as unknown as { id: string }).id;
   const roleSet = await ownerContext.request.post(`${local}/api/provider/team`, { data: { action: "role", id: memberId, role: "cirak", qualifiedCategories: ["tesisat"] } });
   expect(roleSet.ok()).toBeTruthy();
   await o.reload(step);
   await expect(option).toBeEnabled(step);
   await option.check(step);
   const assignment = () => db.from("order_crew_assignments" as never).select("member_id,customer_decision").eq("order_id" as never, id as never).maybeSingle().then(r => r.data as unknown as { member_id: string; customer_decision: string } | null);
   await expect.poll(async () => (await assignment())?.customer_decision, step).toBe("pending");
   await expect(o.getByText("Müşteri onayı bekleniyor", { exact: false })).toBeVisible(step);
   await expect.poll(async () => (await db.from("notifications").select("title").eq("user_id", customerId).eq("title", "Bu işe kim gelecek?")).data?.length ?? 0, step).toBeGreaterThan(0);
   const crewNotices = () => db.from("notifications").select("title,body").eq("user_id", crewUser).eq("title", "Sana iş atandı").then(r => r.data ?? []);
   // Onay yokken çırak işi göremez ve bildirim almaz.
   expect((await crewNotices()).length).toBe(0);
   await m.goto("/ekip", step);
   await expect(m.getByText("Şu anda sana atanmış bir iş yok", { exact: false })).toBeVisible(step);

   // Müşteri önce reddeder → atama kalkar, ustaya bildirim; usta yeniden atar → yeni onay; müşteri onaylar.
   const c = await customerContext.newPage();
   c.on("dialog", dialog => void dialog.accept());
   await loginWithEmailMagicLink(c, { email: customerEmail, existingUserId: customerId, nextPath: `/orders/${id}` });
   await expect(c.getByRole("heading", { name: "Bu işe kim gelecek?" })).toBeVisible(step);
   await expect(c.getByText("Yetişkin beyanı: var")).toBeVisible(step);
   await c.getByRole("button", { name: "Kabul etmiyorum" }).click(step);
   await expect.poll(async () => await assignment(), step).toBeNull();
   await expect.poll(async () => (await db.from("notifications").select("title").eq("user_id", owner).eq("title", "Müşteri gelecek kişiyi kabul etmedi")).data?.length ?? 0, step).toBeGreaterThan(0);
   await o.reload(step);
   await o.getByRole("radio", { name: new RegExp(memberName) }).check(step);
   await expect.poll(async () => (await assignment())?.customer_decision, step).toBe("pending");
   await c.reload(step);
   await c.getByRole("button", { name: "Gelecek kişiyi onayla" }).click(step);
   await expect.poll(async () => (await assignment())?.customer_decision, step).toBe("approved");
   await expect(c.getByText("Onaylandı · kapıda Face ID ile doğrulanır")).toBeVisible(step);
   // Çırağın bildirimi onaydan sonra yazılır; ücret içermez.
   await expect.poll(async () => (await crewNotices()).length, step).toBe(1);
   expect((await crewNotices())[0]?.body).not.toMatch(/850|TL/);

   // Usta sipariş listesinde de görür.
   await o.goto("/provider-dashboard/orders?view=active", step);
   await expect(o.getByText(`Bu işe ${memberName} gidecek`).first()).toBeVisible(step);

   await c.goto("/orders?view=active", step);
   await expect(c.getByText(`Gelecek kişi: ${memberName}`).first()).toBeVisible(step);
   await c.goto(`/orders/${id}`, step);
   await expect(c.getByText("Gelecek kişi", { exact: true })).toBeVisible(step);
   await expect(c.getByText(memberName, { exact: false }).first()).toBeVisible(step);
   await expect(c.getByText(`${prepared.provider.name} ekibinden · Face ID ile doğrulanır`)).toBeVisible(step);
  });

  await test.step("çırak kendi Face ID'siyle yola çıkar, kapıda yeniden doğrular; ücret görmez", async () => {
   await m.goto("/ekip", step);
   await expect(m.getByRole("link", { name: new RegExp("E2E Synthetic Crew Appointment") })).toBeVisible(step);
   await m.goto(`/orders/${id}`, step);
   await expect(m.getByText("Hizmet bedeli", { exact: true })).toHaveCount(0);
   await expect(m.getByText("Brüt hak ediş", { exact: true })).toHaveCount(0);
   await expect(m.getByText(/Toplam · tüm ücretler dahil/)).toHaveCount(0);
   await expect(m.getByRole("button", { name: "Yola Çıktım", exact: true })).toBeDisabled(step);
   await m.bringToFront();
   await m.getByRole("button", { name: "Face ID ile doğrula", exact: true }).click(step);
   await expect(m.getByRole("status").filter({ hasText: "Doğrulandı: E2E Çırak iPhone" })).toBeVisible(step);
   await m.getByRole("button", { name: "Yola Çıktım", exact: true }).click(step);
   await expect.poll(status, step).toBe("PROVIDER_ON_THE_WAY");
   await m.bringToFront();
   await m.getByRole("button", { name: "Face ID ile doğrula", exact: true }).click(step);
   await expect(m.getByRole("status").filter({ hasText: "Doğrulandı: E2E Çırak iPhone" })).toBeVisible(step);
   const verified = await db.from("order_start_verifications").select("passkey_id").eq("order_id", id);
   expect(verified.data?.length).toBe(1);
   // Doğrulayan anahtar çırağın anahtarıdır, ustanın değil.
   const key = await db.from("provider_passkeys").select("label").eq("id", verified.data![0]!.passkey_id).single();
   expect(key.data?.label).toBe("E2E Çırak iPhone");
  });

  let code = "";
  await test.step("müşteri 'Usta yanımda' ile kodu açar; çırak kodu girip başlar", async () => {
   const c = customerContext.pages()[0]!;
   await c.reload(step);
   await c.getByText("Konum çalışmıyor mu?", { exact: true }).click(step);
   await c.getByRole("button", { name: "Usta yanımda, kodu göster", exact: true }).click(step);
   const doorCode = c.getByLabel("Kapı kodun");
   await expect(doorCode).toHaveText(/^\d{6}$/, step);
   code = (await doorCode.textContent()) || "";
   await m.bringToFront();
   await m.reload(step);
   const startButton = m.getByRole("button", { name: "Hizmete Başladım", exact: true });
   await expect(async () => {
    await m.getByLabel("Müşterinin altı haneli kapı kodu").fill(code, { timeout: 5_000 });
    await expect(startButton).toBeEnabled({ timeout: 3_000 });
   }).toPass(step);
   await startButton.click(step);
   await expect.poll(status, step).toBe("IN_PROGRESS");
   // İş başladı: atama kapanır, usta "kim gidecek?" seçimini artık görmez; gelecek kişi kayıtlı kalır.
   await o.goto(`/orders/${id}`, step);
   await expect(o.getByRole("heading", { name: "Hizmet devam ediyor", exact: true })).toBeVisible(step);
   await expect(o.getByRole("heading", { name: "Bu işe kim gidecek?" })).toHaveCount(0);
   await expect(o.getByText("Gelecek kişi", { exact: true })).toBeVisible(step);
  });
 } finally { await ownerContext.close(); await crewContext.close(); await customerContext.close(); }
});
