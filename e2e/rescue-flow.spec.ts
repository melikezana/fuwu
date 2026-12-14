import { expect, test } from "./fixtures";
import { getTestAdminClient, loginWithEmailMagicLink, skipUnlessLocalSupabase, createCommerceFixture, ensureTestUserRole, uniqueE2EEmail } from "./helpers";

// FUWU Rescue: usta işe başlamadan randevuyu iptal eder; müşteri kimin iptal ettiğini görür ve "Başka Usta Bul" ile aynı hizmete gider.
test("FUWU Rescue: provider cancels before the job, customer gets a rescue path", async ({ browser }) => {
 test.setTimeout(180_000);
 skipUnlessLocalSupabase();
 const customer = uniqueE2EEmail("rescue-customer"), provider = uniqueE2EEmail("rescue-provider");
 const customerId = await ensureTestUserRole(customer, "customer"), owner = await ensureTestUserRole(provider, "provider");
 const prepared = await createCommerceFixture(owner), id = crypto.randomUUID(), db = getTestAdminClient();
 const insert = await db.from("commerce_orders").insert({ id, customer_id: customerId, provider_id: prepared.provider.id, offering_id: prepared.offeringId, service_name: "E2E Synthetic Rescue Appointment", scope: "E2E synthetic service scope", provider_name: prepared.provider.name, district_id: prepared.districtId, district_name: "E2E District", address: "E2E isolated synthetic address 11", starts_at: new Date(Date.now() + 3 * 3600000).toISOString(), ends_at: new Date(Date.now() + 4 * 3600000).toISOString(), total_minor: 85000, commission_minor: 8500, provider_gross_minor: 76500, status: "CONFIRMED", payment_status: "UNPAID", payment_method: "PAY_AT_DOOR", expires_at: new Date(Date.now() + 3600000).toISOString(), idempotency_key: crypto.randomUUID() });
 expect(insert.error).toBeNull();
 const providerContext = await browser.newContext(), customerContext = await browser.newContext();
 try {
  const p = await providerContext.newPage();
  p.on("dialog", dialog => void dialog.accept());
  await loginWithEmailMagicLink(p, { email: provider, existingUserId: owner, role: "provider", nextPath: `/orders/${id}` });
  await p.getByText("Gelemeyecek misin?", { exact: true }).click({ timeout: 45_000 });
  await p.getByRole("button", { name: "Randevuyu İptal Et", exact: true }).click({ timeout: 15_000 });
  await expect.poll(async () => (await db.from("commerce_orders").select("status,cancelled_by").eq("id", id).single()).data, { timeout: 30_000 }).toEqual({ status: "CANCELLED", cancelled_by: "provider" });

  const c = await customerContext.newPage();
  await loginWithEmailMagicLink(c, { email: customer, existingUserId: customerId, nextPath: `/orders/${id}` });
  await expect(c.getByRole("heading", { name: /Ustan gelemeyecek/ })).toBeVisible({ timeout: 45_000 });
  const rescue = c.getByRole("link", { name: "Başka Usta Bul", exact: true });
  await expect(rescue).toBeVisible();
  expect(await rescue.getAttribute("href")).toMatch(new RegExp(`district=${prepared.districtId}&rescue=${id}`));
  // Ustanın kendi profili yeniden önerilmez: bağlantı belirli bir ustaya bağlı değildir.
  expect(await rescue.getAttribute("href")).not.toContain("provider=");
 } finally {
  await providerContext.close(); await customerContext.close();
 }
});
