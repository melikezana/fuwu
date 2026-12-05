import { expect, test } from "./fixtures";
import { getTestAdminClient, skipUnlessLocalSupabase } from "./helpers";

test.describe("direct purchase entry", () => {
  test("legacy links retain category and district in the service catalog", async ({ page }) => {
    await page.goto("/request?service=tesisat&district=Kad%C4%B1k%C3%B6y&offer_amount=1");
    await expect(page).toHaveURL(url => url.pathname === "/services" && url.searchParams.get("category") === "tesisat" && url.searchParams.get("district") === "Kadıköy" && !url.searchParams.has("offer_amount"));
    await expect(page.getByTestId("request-form")).toHaveCount(0);
  });
  test("home opens with the single Fuwi entry for customers and provider onboarding", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Ne lazım?", exact: true, level: 1 })).toBeVisible();
    await expect(page.getByRole("search", { name: "Fuwi'ye sor" }).getByRole("button", { name: "Gönder", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Usta ol", exact: true }).click();
    // Usta başvurusu aynı sohbette: giriş yapmamış kişi telefonla girişe yönlendirilir, dönünce sohbet kaldığı yerden sürer.
    await expect(page.getByRole("log")).toContainText("belgelerin ve Face ID");
    await expect(page.getByRole("log").getByRole("link", { name: "Telefonla giriş yap" })).toHaveAttribute("href", /next=%2F%3Ffuwi%3Dusta/);
    await expect(page.getByRole("button", { name: "Baştan başla" })).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
  });
  test("Fuwi switches to English, Arabic (right to left) and Russian and remembers the choice", async ({ page }) => {
    await page.goto("/");
    const languages = page.getByRole("group", { name: "Dil" });
    await languages.getByRole("button", { name: "English" }).click();
    await expect(page.getByRole("heading", { name: "What do you need?", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Become a pro", exact: true })).toBeVisible();
    await page.getByRole("group", { name: "Language" }).getByRole("button", { name: "العربية" }).click();
    await expect(page.getByRole("heading", { name: "ماذا تحتاج؟", level: 1 })).toBeVisible();
    await expect(page.locator(".fuwi-entry")).toHaveAttribute("dir", "rtl");
    await page.reload();
    await expect(page.getByRole("heading", { name: "ماذا تحتاج؟", level: 1 })).toBeVisible();
    await page.getByRole("group", { name: "اللغة" }).getByRole("button", { name: "Русский" }).click();
    await expect(page.getByRole("heading", { name: "Что вам нужно?", level: 1 })).toBeVisible();
    await page.getByRole("group", { name: "Язык" }).getByRole("button", { name: "Türkçe" }).click();
    await expect(page.getByRole("heading", { name: "Ne lazım?", exact: true, level: 1 })).toBeVisible();
  });
  test("Fuwi answers a spoken-style problem with the best provider or a bookable service", async ({ page }) => {
    skipUnlessLocalSupabase();
    await page.addInitScript(() => localStorage.setItem("fuwu:district", "Kadıköy"));
    await page.goto("/");
    await page.getByRole("textbox", { name: "Ne lazım?" }).fill("Mutfakta musluk damlatıyor");
    await page.getByRole("button", { name: "Gönder", exact: true }).click();
    const log = page.getByRole("log");
    await expect(log).toContainText("Mutfakta musluk damlatıyor");
    await expect(log.getByRole("link").first()).toBeVisible({ timeout: 30_000 });
    const confirm = log.getByRole("link", { name: "Onayla", exact: true });
    if (await confirm.count()) {
      const href = new URL(await confirm.getAttribute("href") ?? "", "http://fuwu.test");
      expect(href.pathname).toMatch(/^\/services\//);
      expect(href.searchParams.get("slot")).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      await confirm.click();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });
  test("all eleven active categories retain district filters and expose the real catalog", async ({ page }) => {
    skipUnlessLocalSupabase();
    const slugs=["bahce-bakimi","boya-badana","cilingir","elektrik-hizmeti","hali-yikama","havuz-bakimi","klima-beyaz-esya","mobilya-montaj","nakliye-yardimi","temizlik","tesisat"];
    const categories=await getTestAdminClient().from("service_categories").select("id,name,slug,is_active").in("slug",slugs);expect(categories.error).toBeNull();expect(categories.data).toHaveLength(11);
    for(const category of categories.data!) {
      expect(category.is_active).toBe(true);
      expect((await page.goto(`/services?category=${category.slug}&district=Kad%C4%B1k%C3%B6y`))?.status()).toBe(200);
      await expect(page.getByRole("heading",{name:category.name,exact:true,level:1})).toBeVisible();
      await expect(page.getByRole("navigation",{name:"Hizmet kategorileri"}).locator('[aria-current="page"]')).toHaveAttribute("href",`/services?category=${category.slug}&district=Kad%C4%B1k%C3%B6y`);
      await expect(page.locator('.catalog-payment-note:visible')).toContainText("Online güvenli ödeme");
      const links=await page.locator('.commerce-service-card:visible h3 a').evaluateAll(elements=>elements.map(element=>(element as HTMLAnchorElement).search));
      expect(links.every(query=>new URLSearchParams(query).get('district')==='Kadıköy')).toBe(true);
    }
  });
});
