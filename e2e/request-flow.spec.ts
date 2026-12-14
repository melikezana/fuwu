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
    // Sayfa henüz hydrate olmadan yapılan tıklama boşa gider (paralel yükte görüldü): sohbet açılana kadar tıklama yinelenir.
    await expect(async () => {
      await page.getByRole("button", { name: "Usta ol", exact: true }).click({ timeout: 2_000 });
      await expect(page.getByRole("log")).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    // Usta başvurusu aynı sohbette: giriş yapmamış kişi telefonla girişe yönlendirilir, dönünce sohbet kaldığı yerden sürer.
    await expect(page.getByRole("log")).toContainText("belgelerin, Face ID");
    await expect(page.getByRole("log").getByRole("link", { name: "Giriş yap", exact: true })).toHaveAttribute("href", /next=%2F%3Ffuwi%3Dusta/);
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
    // Konuşarak sipariş: "Onayla" sohbette adres/ödeme/not kartını açar; son adım sipariş sayfasında, sözleşme onayıyla.
    const confirm = log.getByRole("button", { name: "Onayla", exact: true });
    if (await confirm.count()) {
      await confirm.click();
      const order = log.getByRole("form", { name: "Siparişi burada tamamlayalım" });
      await expect(order).toBeVisible();
      await expect(order.getByRole("textbox", { name: /Ustaya not/ })).toHaveValue(/musluk/i);
      await order.getByRole("textbox", { name: "Adres", exact: true }).fill("Caferağa Mah. Moda Cad. No 12 Daire 5");
      await order.getByRole("button", { name: "Son adıma geç", exact: true }).click();
      await expect(page).toHaveURL(/\/services\/[^?]+\?.*slot=\d{4}-\d{2}-\d{2}T/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });
  test("Fuwi answers platform questions at once and sends a photo of the problem", async ({ page }) => {
    skipUnlessLocalSupabase();
    await page.addInitScript(() => localStorage.setItem("fuwu:district", "Kadıköy"));
    await page.goto("/");
    const log = page.getByRole("log");
    // Platform sorusu: ilçe sorulmadan, bilgi tabanından doğru cevap.
    await page.getByRole("textbox", { name: "Ne lazım?" }).fill("Ödeme nasıl yapılıyor?");
    await page.getByRole("button", { name: "Gönder", exact: true }).click();
    await expect(log).toContainText(/ustana nakit|kartınla online/, { timeout: 30_000 });
    await expect(log.getByRole("button", { name: "Konumumu kullan" })).toHaveCount(0);
    // Fotoğraf: küçültülüp sorunun yanında gönderilir; önizleme kaldırılabilir.
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAH0lEQVR4XmM8UaHBQApgIkUxCIxqIAaMhhIxgPahBACAnAGI48ql1AAAAABJRU5ErkJggg==", "base64");
    await page.locator('.fuwi-composer input[type="file"]').setInputFiles({ name: "lavabo.png", mimeType: "image/png", buffer: png });
    await expect(page.getByRole("button", { name: "Fotoğrafı kaldır" })).toBeVisible();
    await page.getByRole("textbox", { name: /Ne lazım|Yaz/ }).first().fill("Lavabonun altından su damlıyor");
    // Chromium dosya içeren gövdeyi Playwright'a vermez; isteğin gidip önizlemenin temizlenmesi doğrulanır.
    const analyze = page.waitForRequest(request => request.url().includes("/api/ai-assistant/analyze") && request.method() === "POST");
    await page.getByRole("button", { name: "Gönder", exact: true }).click();
    expect((await analyze).headers()["content-type"] ?? "").toContain("multipart/form-data");
    await expect(page.getByRole("button", { name: "Fotoğrafı kaldır" })).toHaveCount(0);
    await expect(log.getByRole("link").first()).toBeVisible({ timeout: 30_000 });
  });
  test("Fuwi finds the customer's district from location and sends the point for distance", async ({ page, baseURL }) => {
    skipUnlessLocalSupabase();
    await page.context().grantPermissions(["geolocation"], { origin: baseURL });
    await page.context().setGeolocation({ latitude: 40.9875, longitude: 29.027, accuracy: 20 });
    await page.route("**/api/geo/reverse**", route => route.fulfill({ json: { district: "kadikoy", area: "Caferağa Mah.", line: "Caferağa Mah., Moda Cd.", outside: false, source: "osm" } }));
    await page.goto("/");
    // İzin daha önce verildiği için konum sessizce bulunur.
    await expect(page.getByRole("button", { name: /Caferağa Mah\., Kadıköy/ })).toBeVisible({ timeout: 15_000 });
    const analyze = page.waitForRequest(request => request.url().includes("/api/ai-assistant/analyze") && request.method() === "POST");
    await page.getByRole("textbox", { name: "Ne lazım?" }).fill("Mutfakta musluk damlatıyor");
    await page.getByRole("button", { name: "Gönder", exact: true }).click();
    const body = (await analyze).postData() ?? "";
    expect(body).toContain('name="district"\r\n\r\nKadıköy');
    expect(body).toMatch(/name="latitude"\r\n\r\n40\.98/);
    await expect(page.getByRole("log").getByRole("link").first()).toBeVisible({ timeout: 30_000 });
  });
  test("without location permission Fuwi asks for location and accepts a spoken district", async ({ page }) => {
    skipUnlessLocalSupabase();
    await page.goto("/");
    await page.getByRole("textbox", { name: "Ne lazım?" }).fill("Ev temizliği istiyorum");
    await page.getByRole("button", { name: "Gönder", exact: true }).click();
    const log = page.getByRole("log");
    await expect(log.getByRole("button", { name: "Konumumu kullan" })).toBeVisible();
    await page.getByRole("textbox", { name: "Ne lazım?" }).fill("Kadıköy'deyim");
    await page.getByRole("button", { name: "Gönder", exact: true }).click();
    await expect(log.getByRole("button", { name: "Konumumu kullan" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Konumu değiştir: Kadıköy/ })).toBeVisible();
    await expect(log.getByRole("link").first()).toBeVisible({ timeout: 30_000 });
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
      await expect(page.locator('.catalog-payment-note:visible')).toContainText(/Online güvenli ödeme|nakit ya da IBAN/);
      const links=await page.locator('.commerce-service-card:visible h3 a').evaluateAll(elements=>elements.map(element=>(element as HTMLAnchorElement).search));
      expect(links.every(query=>new URLSearchParams(query).get('district')==='Kadıköy')).toBe(true);
    }
  });
});
