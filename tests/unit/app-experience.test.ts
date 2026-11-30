import { afterEach, describe, expect, it, vi } from "vitest";
import { railServices } from "@/lib/app/rail-services";
import { withDistrict } from "@/lib/app/district-preference";
import { logError, logWarn } from "@/lib/logger";
import type { CatalogService, PublicOffer } from "@/lib/commerce/types";

const service = (id: string, categoryId: string, pricing: CatalogService["pricing_type"] = "FIXED_PRICE"): CatalogService => ({
  id, category_id: categoryId, slug: `hizmet-${id}`, name: `Hizmet ${id}`, description: "", scope: "", exclusions: "", image_url: "", pricing_type: pricing, is_active: true,
});
const offer = (id: string, serviceId: string, price: number, customer?: number, duration = 60): PublicOffer => ({
  id, provider_id: `p-${id}`, service_id: serviceId, variant_id: null, price_minor: price, customer_price_minor: customer, duration_minutes: duration, district_ids: [], variant_name: null, provider_name: "Usta", profile_image_url: null, rating: null, review_count: 0,
});
const categories = [
  { id: "c-clean", name: "Temizlik", slug: "temizlik", is_active: true },
  { id: "c-plumb", name: "Tesisat", slug: "tesisat", is_active: true },
];

describe("ana sayfa vitrini (railServices)", () => {
  it("yalnızca satışa açık hizmetleri, her şey dahil en düşük fiyatla ve öncelikli kategori sırasıyla gösterir", () => {
    const rail = railServices({
      unavailable: false,
      categories,
      services: [service("a", "c-clean"), service("b", "c-plumb", "DIAGNOSTIC_SERVICE"), service("c", "c-plumb")],
      offers: [offer("1", "a", 100_000, 105_000, 240), offer("2", "a", 90_000, 94_500, 180), offer("3", "b", 50_000, 52_500)],
    });
    expect(rail.map(item => item.id)).toEqual(["b", "a"]);
    expect(rail[0]).toMatchObject({ categorySlug: "tesisat", priceMinor: 52_500, fixedPrice: true, diagnostic: true });
    expect(rail[1]).toMatchObject({ categorySlug: "temizlik", priceMinor: 94_500, fixedPrice: false, durationMinutes: 180 });
  });

  it("katalog doğrulanamıyorsa hiçbir fiyat göstermez", () => {
    expect(railServices({ unavailable: true, categories, services: [service("a", "c-clean")], offers: [offer("1", "a", 100)] })).toEqual([]);
  });
});

describe("seçili ilçe bağlantıları (withDistrict)", () => {
  it("mevcut parametreleri koruyarak ilçeyi ekler; ilçe yoksa bağlantıyı değiştirmez", () => {
    expect(withDistrict("/services?category=tesisat", "Kadıköy")).toBe("/services?category=tesisat&district=Kad%C4%B1k%C3%B6y");
    expect(withDistrict("/services", "Şişli")).toBe("/services?district=%C5%9Ei%C5%9Fli");
    expect(withDistrict("/services?category=tesisat", "")).toBe("/services?category=tesisat");
  });
});

describe("sunucu günlüğü", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("üretimde hata ve uyarıları maskeli tek satır JSON olarak yazar", () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    logError(new Error("insert failed for musteri@example.com +90 532 123 45 67"), { phone: "05321234567", code: "42501" });
    logWarn("Payment tracking failed.", { classification: "payment_tracking_unavailable" });
    const written = JSON.parse(String(error.mock.calls[0][0]));
    expect(written).toMatchObject({ level: "error", context: { phone: "[redacted]", code: "42501" } });
    expect(written.message).toContain("insert failed");
    expect(JSON.stringify(error.mock.calls)).not.toMatch(/musteri@example\.com|532 123 45 67|05321234567/);
    expect(JSON.parse(String(warn.mock.calls[0][0]))).toMatchObject({ level: "warn", message: "[FUWU] Payment tracking failed." });
  });
});
