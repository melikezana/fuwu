import type { AssistantCategory } from "@/lib/ai/assistant-schema";
import { assistantCategorySlugs } from "@/lib/ai/service-recommendations";
import type { CatalogCategory } from "@/lib/commerce/catalog-navigation";
import type { CatalogService, PublicOffer, Slot } from "@/lib/commerce/types";

// Fuwi'nin "en iyisi hazır" kararı: sorunla en ilgili hizmetten, müşterinin ilçesine hizmet veren
// ustaların paketleri; en yakın müsait saat, puan ve fiyata göre sıralanır. Yalnızca katalogdaki
// gerçek veriden gelir; uydurma usta, fiyat veya saat üretilmez.

export type AssistantMatch = {
  offerId: string;
  providerId: string;
  providerName: string;
  profileImageUrl: string | null;
  serviceId: string;
  serviceName: string;
  serviceSlug: string;
  variantId: string | null;
  variantName: string | null;
  priceMinor: number;
  durationMinutes: number;
  rating: number | null;
  reviewCount: number;
  districtId: string;
  slot: Slot | null;
  /** Rezervasyon sayfası: usta, paket, ilçe ve (varsa) saat önceden seçili gelir. */
  bookingHref: string;
  reasons: string[];
};

export type MatchCatalog = { categories: CatalogCategory[]; services: CatalogService[]; offers: PublicOffer[]; districts: { id: string; name: string }[] };
export type SlotFinder = (offerId: string, districtId: string) => Promise<Slot | null>;

const fold = (value: string) => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");
const words = (value: string) => fold(value).split(/[^a-z0-9]+/).filter(word => word.length >= 3);

/** İlçe kimliği ya da adı (büyük/küçük harf ve Türkçe karakter farkı gözetmeden). */
export function resolveDistrict(districts: { id: string; name: string }[], value: string | null | undefined) {
  if (!value) return null;
  const wanted = fold(value.trim());
  return districts.find(district => district.id === value || fold(district.name) === wanted) ?? null;
}

/** Kullanıcının cümlesiyle hizmet adı/kapsamı arasındaki ortak kök sayısı (5 harflik kök, Türkçe eklere dayanıklı). */
export function serviceRelevance(text: string, service: Pick<CatalogService, "name" | "description" | "scope">) {
  const stems = new Set(words(text).map(word => word.slice(0, 5)));
  if (!stems.size) return 0;
  const name = words(service.name).map(word => word.slice(0, 5));
  const body = words(`${service.description ?? ""} ${service.scope ?? ""}`).map(word => word.slice(0, 5));
  return name.filter(stem => stems.has(stem)).length * 3 + new Set(body.filter(stem => stems.has(stem))).size;
}

const price = (offer: PublicOffer) => offer.customer_price_minor ?? offer.price_minor;

/** Sorunla en ilgili hizmetlerin, ilçeye hizmet veren aday paketleri (en fazla `limit`). */
export function candidateOffers(input: { category: AssistantCategory; text: string; districtId: string; catalog: MatchCatalog; limit?: number }) {
  if (input.category === "unknown") return [];
  const slugs = new Set(assistantCategorySlugs[input.category]);
  const categoryIds = new Set(input.catalog.categories.filter(item => slugs.has(item.slug)).map(item => item.id));
  const services = input.catalog.services.filter(service => service.is_active && categoryIds.has(service.category_id));
  const offersFor = (serviceId: string) => input.catalog.offers.filter(offer => offer.service_id === serviceId && price(offer) > 0 && offer.district_ids.includes(input.districtId));
  const ranked = services
    .map(service => ({ service, relevance: serviceRelevance(input.text, service), offers: offersFor(service.id) }))
    .filter(entry => entry.offers.length > 0)
    .sort((a, b) => b.relevance - a.relevance || b.offers.length - a.offers.length);
  if (!ranked.length) return [];
  // İlgili hizmet bulunduysa yalnızca en ilgili hizmetler; bulunamadıysa kategorinin tümü.
  const top = ranked[0].relevance > 0 ? ranked.filter(entry => entry.relevance >= ranked[0].relevance - 1).slice(0, 2) : ranked;
  return top
    .flatMap(entry => entry.offers.map(offer => ({ offer, service: entry.service })))
    .sort((a, b) => (b.offer.review_count > 0 ? b.offer.rating ?? 0 : 0) - (a.offer.review_count > 0 ? a.offer.rating ?? 0 : 0) || price(a.offer) - price(b.offer))
    .slice(0, input.limit ?? 6);
}

type Scored = { offer: PublicOffer; service: CatalogService; slot: Slot | null };

/** Puanlama: en yakın saat %45, puan %30, fiyat %25. Saati olmayan paket sona kalır. */
export function rankMatches(candidates: Scored[], districtId: string, now = Date.now(), limit = 3): AssistantMatch[] {
  const withSlot = candidates.filter(candidate => candidate.slot);
  if (!withSlot.length) return [];
  const minPrice = Math.min(...withSlot.map(candidate => price(candidate.offer)));
  const hours = (slot: Slot) => Math.max(0, (Date.parse(slot.starts_at) - now) / 3_600_000);
  const score = ({ offer, slot }: Scored) => {
    const soon = 1 - Math.min(hours(slot!), 72) / 72;
    const rating = offer.review_count > 0 && offer.rating ? Math.max(0, Math.min(1, (offer.rating - 3) / 2)) : 0.5;
    return soon * 0.45 + rating * 0.3 + (minPrice / price(offer)) * 0.25;
  };
  const sorted = [...withSlot].sort((a, b) => score(b) - score(a) || Date.parse(a.slot!.starts_at) - Date.parse(b.slot!.starts_at));
  const earliest = Math.min(...withSlot.map(candidate => Date.parse(candidate.slot!.starts_at)));
  const bestRated = Math.max(...withSlot.map(candidate => (candidate.offer.review_count > 0 ? candidate.offer.rating ?? 0 : 0)));
  return sorted.slice(0, limit).map(({ offer, service, slot }) => {
    const reasons: string[] = [];
    if (Date.parse(slot!.starts_at) === earliest) reasons.push("En erken müsait");
    if (bestRated > 0 && offer.review_count > 0 && offer.rating === bestRated) reasons.push("En yüksek puan");
    if (price(offer) === minPrice) reasons.push("En uygun fiyat");
    const query = new URLSearchParams({ provider: offer.provider_id, district: districtId, slot: slot!.starts_at });
    if (offer.variant_id) query.set("variant", offer.variant_id);
    return {
      offerId: offer.id,
      providerId: offer.provider_id,
      providerName: offer.provider_name.replace(/\s+/g, " ").trim().slice(0, 80),
      profileImageUrl: offer.profile_image_url,
      serviceId: service.id,
      serviceName: service.name,
      serviceSlug: service.slug,
      variantId: offer.variant_id,
      variantName: offer.variant_name,
      priceMinor: price(offer),
      durationMinutes: offer.duration_minutes,
      rating: offer.review_count > 0 ? offer.rating : null,
      reviewCount: offer.review_count,
      districtId,
      slot,
      bookingHref: `/services/${encodeURIComponent(service.slug)}?${query}`,
      reasons: reasons.slice(0, 2),
    };
  });
}

/** İstanbul saatine göre gün (YYYY-AA-GG), `offset` gün sonrası. */
export function istanbulDay(now: number, offset: number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now + offset * 86_400_000));
}

export async function findAssistantMatches(input: {
  category: AssistantCategory;
  text: string;
  district: string | null;
  catalog: MatchCatalog;
  findSlot: SlotFinder;
  now?: number;
}): Promise<{ districtId: string | null; matches: AssistantMatch[] }> {
  const district = resolveDistrict(input.catalog.districts, input.district);
  if (!district) return { districtId: null, matches: [] };
  const candidates = candidateOffers({ category: input.category, text: input.text, districtId: district.id, catalog: input.catalog });
  if (!candidates.length) return { districtId: district.id, matches: [] };
  const withSlots = await Promise.all(candidates.map(async candidate => ({ ...candidate, slot: await input.findSlot(candidate.offer.id, district.id).catch(() => null) })));
  return { districtId: district.id, matches: rankMatches(withSlots, district.id, input.now) };
}

const istDay = (ms: number) => istanbulDay(ms, 0);
const istTime = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const istDate = (iso: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", weekday: "short" }).format(new Date(iso));

/** "Bugün 17:00", "Yarın 09:00" ya da "5 Aralık Cmt 10:00". */
export function slotLabel(iso: string, now: number) {
  const day = istDay(Date.parse(iso));
  if (day === istDay(now)) return `Bugün ${istTime(iso)}`;
  if (day === istDay(now + 86_400_000)) return `Yarın ${istTime(iso)}`;
  return `${istDate(iso)} ${istTime(iso)}`;
}
