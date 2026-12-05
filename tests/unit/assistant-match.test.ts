import { describe, expect, it } from "vitest";
import { candidateOffers, findAssistantMatches, rankMatches, resolveDistrict, serviceRelevance, slotLabel, type MatchCatalog } from "@/lib/ai/assistant-match";
import type { CatalogService, PublicOffer } from "@/lib/commerce/types";

const NOW = Date.parse("2026-12-05T09:00:00+03:00");
const kadikoy = { id: "11111111-1111-4111-8111-111111111111", name: "Kadıköy" };
const sisli = { id: "22222222-2222-4222-8222-222222222222", name: "Şişli" };
const service = (id: string, name: string, scope = ""): CatalogService => ({ id, category_id: "cat-tesisat", slug: id, name, description: "", scope, exclusions: "", image_url: "", pricing_type: "FIXED_PRICE", is_active: true });
const offer = (id: string, serviceId: string, priceMinor: number, rating: number | null, reviews: number, districts = [kadikoy.id]): PublicOffer => ({
  id, provider_id: `p-${id}`, service_id: serviceId, variant_id: null, price_minor: priceMinor, customer_price_minor: priceMinor, duration_minutes: 60, district_ids: districts,
  variant_name: null, provider_name: `Usta ${id}`, profile_image_url: null, rating, review_count: reviews,
});
const catalog: MatchCatalog = {
  categories: [{ id: "cat-tesisat", name: "Tesisat", slug: "tesisat" }],
  services: [service("kacak", "Su kaçağı tamiri", "Lavabo altı sızıntı ve bağlantılar"), service("klozet", "Klozet montajı")],
  offers: [offer("a", "kacak", 90000, 4.9, 12), offer("b", "kacak", 75000, 4.6, 3), offer("c", "kacak", 80000, null, 0), offer("d", "klozet", 50000, 5, 40), offer("e", "kacak", 60000, 5, 9, [sisli.id])],
  districts: [kadikoy, sisli],
};
const slotAt = (hours: number) => ({ starts_at: new Date(NOW + hours * 3_600_000).toISOString(), ends_at: new Date(NOW + (hours + 1) * 3_600_000).toISOString() });

describe("Fuwi en iyi usta eşleştirmesi", () => {
  it("ilçeyi ad ya da kimlikle, Türkçe harf farkına bakmadan bulur", () => {
    expect(resolveDistrict(catalog.districts, "kadıköy")?.id).toBe(kadikoy.id);
    expect(resolveDistrict(catalog.districts, sisli.id)?.name).toBe("Şişli");
    expect(resolveDistrict(catalog.districts, "Ankara")).toBeNull();
  });
  it("cümleyle en ilgili hizmeti seçer ve başka ilçedeki paketi almaz", () => {
    expect(serviceRelevance("lavabonun altından su kaçağı var", catalog.services[0])).toBeGreaterThan(serviceRelevance("lavabonun altından su kaçağı var", catalog.services[1]));
    const ids = candidateOffers({ category: "plumbing", text: "Lavabonun altından su kaçağı var", districtId: kadikoy.id, catalog }).map(item => item.offer.id);
    expect(ids.sort()).toEqual(["a", "b", "c"]);
  });
  it("en yakın saat, puan ve fiyatı birlikte tartar; saati olmayanı önermez", () => {
    const [kacak] = catalog.services;
    const ranked = rankMatches([
      { offer: catalog.offers[0], service: kacak, slot: slotAt(30) },
      { offer: catalog.offers[1], service: kacak, slot: slotAt(2) },
      { offer: catalog.offers[2], service: kacak, slot: null },
    ], kadikoy.id, NOW);
    expect(ranked.map(match => match.offerId)).toEqual(["b", "a"]);
    expect(ranked[0].reasons).toContain("En erken müsait");
    expect(ranked[0].bookingHref).toContain(`district=${kadikoy.id}`);
    expect(new URL(ranked[0].bookingHref, "https://fuwu.test").searchParams.get("slot")).toBe(slotAt(2).starts_at);
  });
  it("ilçe bilinmiyorsa eşleşme yapmaz, slot sorgusu da göndermez", async () => {
    let calls = 0;
    const result = await findAssistantMatches({ category: "plumbing", text: "su kaçağı", district: null, catalog, findSlot: async () => { calls++; return null; }, now: NOW });
    expect(result).toEqual({ districtId: null, matches: [] });
    expect(calls).toBe(0);
  });
  it("saat etiketini İstanbul saatine göre bugün/yarın diye yazar", () => {
    expect(slotLabel("2026-12-05T17:00:00+03:00", NOW)).toBe("Bugün 17:00");
    expect(slotLabel("2026-12-06T09:30:00+03:00", NOW)).toBe("Yarın 09:30");
    expect(slotLabel("2026-12-08T10:00:00+03:00", NOW)).toMatch(/8 Aralık .* 10:00/);
  });
});
