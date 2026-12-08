import { describe, expect, it, vi } from "vitest";
import { buildStoreOptions, draftStoreSetup, matchDistricts, parseHoursRules, priceIn, ruleDraft, sanitizeStoreDraft } from "@/services/ai/store-assist";
import type { CatalogService, ServiceVariant } from "@/lib/commerce/types";

const service = (id: string, name: string, pricing_type: CatalogService["pricing_type"] = "FIXED_PRICE"): CatalogService => ({ id, category_id: "c1", slug: id, name, description: "", scope: "", exclusions: "", image_url: "", pricing_type, is_active: true });
const services = [service("s1", "Musluk montajı"), service("s2", "Mobilya montajı"), service("s3", "Kapı açma"), service("s4", "Ev temizliği", "VARIANT_BASED"), service("s5", "Detaylı ev temizliği", "VARIANT_BASED")];
const variants: ServiceVariant[] = [
  { id: "v1", service_id: "s4", name: "1+1 ev", is_active: true },
  { id: "v2", service_id: "s4", name: "2+1 ev", is_active: true },
  { id: "v3", service_id: "s5", name: "2+1 ev", is_active: true },
  { id: "v4", service_id: "s4", name: "Başka ustanın paketi", is_active: true, provider_id: "other" },
];
const districts = [
  { id: "d1", name: "Kadıköy" }, { id: "d2", name: "Üsküdar" }, { id: "d3", name: "Beşiktaş" }, { id: "d4", name: "Ataşehir" }, { id: "d5", name: "Şile" }, { id: "d6", name: "Silivri" },
];
const options = buildStoreOptions(services, variants, "me");

describe("Fuwi ile mağaza kurulumu", () => {
  it("katalog satırlarını mağaza formuyla aynı kuralla çıkarır", () => {
    expect(options.map(o => o.label)).toEqual(["Musluk montajı", "Mobilya montajı", "Kapı açma", "Ev temizliği · 1+1 ev", "Ev temizliği · 2+1 ev", "Detaylı ev temizliği · 2+1 ev"]);
    expect(options.every(o => /^S\d+$/.test(o.key))).toBe(true);
  });

  it("ilçeleri, yakaları ve Türkçe ekleri anlar", () => {
    expect(matchDistricts(["Kadıköy'de ve Üsküdar'da çalışırım"], districts)).toEqual(["d1", "d2"]);
    expect(matchDistricts(["Anadolu yakası"], districts)).toEqual(["d1", "d2", "d4", "d5"]);
    expect(matchDistricts(["Avrupa yakasında"], districts)).toEqual(["d3", "d6"]);
    expect(matchDistricts(["tüm İstanbul"], districts)).toHaveLength(6);
    expect(matchDistricts(["tüm hizmetleri yerinde yaparım"], districts)).toEqual([]);
  });

  it("fiyatı yalnızca açıkça yazılan rakamdan okur", () => {
    expect(priceIn("musluk montaji 750 tl")).toBe(750);
    expect(priceIn("kapi acma 1.500 tl")).toBe(1500);
    expect(priceIn("tasima 2 bin")).toBe(2000);
    expect(priceIn("1,5 bin lira")).toBe(1500);
    expect(priceIn("100 m2 ye kadar hali yikama")).toBeNull();
    expect(priceIn("2 1 ev temizligi")).toBeNull();
  });

  it("çalışma saatlerini ve kapalı günleri ayrıştırır", () => {
    const parsed = parseHoursRules("Hafta içi 09:00-18:00, cumartesi 10-15, pazar kapalı");
    expect(parsed.hours).toEqual([1, 2, 3, 4, 5].map(weekday => ({ weekday, starts_at: "09:00", ends_at: "18:00" })).concat([{ weekday: 6, starts_at: "10:00", ends_at: "15:00" }]));
    expect(parsed.closed).toEqual([0]);
    expect(parseHoursRules("Pazartesi-Çarşamba 8-17").hours.map(h => h.weekday)).toEqual([1, 2, 3]);
    expect(parseHoursRules("7/24 açığım").hours).toHaveLength(7);
    expect(parseHoursRules("çarşıda dükkanım var 9-18").hours).toEqual([]);
  });

  it("yapay zekâ olmadan da taslak çıkarır", () => {
    const draft = ruleDraft("Musluk montajı 750 TL. 2+1 ev temizliği 1500 TL, 3 saat. Kadıköy ve Üsküdar. Hafta içi 9-18", options, districts);
    expect(draft.source).toBe("rules");
    expect(draft.items).toEqual([
      { service_id: "s1", variant_id: null, label: "Musluk montajı", price: 750, duration: null },
      { service_id: "s4", variant_id: "v2", label: "Ev temizliği · 2+1 ev", price: 1500, duration: 180 },
    ]);
    expect(draft.district_ids).toEqual(["d1", "d2"]);
    expect(draft.hours).toHaveLength(5);
  });

  it("belirsiz eşleşmede tahmin yapmaz", () => {
    expect(ruleDraft("montaj 300 TL", options, districts).items).toEqual([]);
  });

  it("model çıktısını yeniden doğrular", () => {
    const draft = sanitizeStoreDraft({
      offerings: [{ key: "S1", price_tl: 750, duration_minutes: 50 }, { key: "S99", price_tl: 1, duration_minutes: null }, { key: "s3", price_tl: -5, duration_minutes: 9999 }],
      districts: ["Kadıköy", "<script>"],
      hours: [{ weekday: 1, starts_at: "9", ends_at: "18:00" }, { weekday: 9, starts_at: "09:00", ends_at: "18:00" }, { weekday: 2, starts_at: "18:00", ends_at: "09:00" }],
      closed_weekdays: [0, 1, 7],
      unmatched: ["Kombi bakımı", "x"],
    }, options, districts);
    expect(draft?.items).toEqual([
      { service_id: "s1", variant_id: null, label: "Musluk montajı", price: 750, duration: 45 },
      { service_id: "s3", variant_id: null, label: "Kapı açma", price: null, duration: null },
    ]);
    expect(draft?.district_ids).toEqual(["d1"]);
    expect(draft?.hours).toEqual([{ weekday: 1, starts_at: "09:00", ends_at: "18:00" }]);
    expect(draft?.closed_weekdays).toEqual([0]);
    expect(draft?.unmatched).toEqual(["Kombi bakımı"]);
    expect(sanitizeStoreDraft("metin", options, districts)).toBeNull();
  });

  it("yapay zekânın kaçırdığı fiyatı ustanın yazdığı rakamdan tamamlar", async () => {
    const request = vi.fn().mockResolvedValue({ json: { offerings: [{ key: "S1", price_tl: null, duration_minutes: null }], districts: ["Anadolu yakası"], hours: [], closed_weekdays: [], unmatched: [] }, provider: "anthropic", requestId: null });
    const draft = await draftStoreSetup("Musluk montajı 750 TL, hafta içi 9-18", options, districts, { request, hasAi: true });
    expect(draft.source).toBe("ai");
    expect(draft.items[0]).toMatchObject({ service_id: "s1", price: 750 });
    expect(draft.district_ids).toEqual(["d1", "d2", "d4", "d5"]);
    expect(draft.hours).toHaveLength(5);
    const prompt = request.mock.calls[0][0];
    expect(prompt.userText).toContain("S1: Musluk montajı");
    expect(prompt.instructions).toContain("Asla tahmin etme");
  });

  it("yapay zekâ düşerse kurallara geçer", async () => {
    const request = vi.fn().mockRejectedValue(new Error("ai-network-error"));
    const draft = await draftStoreSetup("Kapı açma 500 TL", options, districts, { request, hasAi: true });
    expect(draft).toMatchObject({ source: "rules", items: [{ service_id: "s3", price: 500 }] });
  });
});
