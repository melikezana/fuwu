import type { AssistantCategory } from "@/lib/ai/assistant-schema";
import { assistantCategorySlugs } from "@/lib/ai/service-recommendations";
import type { MatchPreference } from "@/lib/ai/match-preference";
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
  /** Keşif ve arıza tespiti hizmeti: fiyat keşif içindir; ek iş yerinde önerilir ve müşteri onayıyla eklenir. */
  diagnostic: boolean;
  durationMinutes: number;
  rating: number | null;
  reviewCount: number;
  districtId: string;
  slot: Slot | null;
  /** Müşterinin konumundan ustaya yaklaşık uzaklık (m); konum yoksa null. approx: ustanın çalışma noktası yok, ilçe merkezinden. */
  distance: { meters: number; approx: boolean } | null;
  /** Müşterinin istediği zaman aralığında mı (tercih yoksa null). */
  inWindow: boolean | null;
  /** Müşteri bütçe söylediyse ve paket üstündeyse true. */
  overBudget: boolean;
  /** Rezervasyon sayfası: usta, paket, ilçe ve (varsa) saat önceden seçili gelir. */
  bookingHref: string;
  reasons: string[];
};

export type MatchCatalog = { categories: CatalogCategory[]; services: CatalogService[]; offers: PublicOffer[]; districts: { id: string; name: string }[] };
export type FoundSlot = Slot & { inWindow?: boolean | null };
export type SlotFinder = (offerId: string, districtId: string) => Promise<FoundSlot | null>;
export type Distances = Map<string, { meters: number; approx: boolean }>;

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

type Scored = { offer: PublicOffer; service: CatalogService; slot: FoundSlot | null };

/**
 * Puanlama: en yakın saat %45, puan %30, fiyat %25. Müşterinin konumu biliniyorsa saat %40, puan %25, fiyat %20,
 * yakınlık %15. Müşteri bir zaman söylediyse (ör. "yarın akşam") o aralıkta saati olan ustalar önce gelir.
 * Müşteri bir öncelik söylediyse ("ucuz olsun", "en iyi puanlı", "en yakın", "hemen") o boyut %60 ağırlık alır,
 * kalan boyutlar %40'ı oranlarıyla paylaşır; bütçe söylediyse bütçe içindeki paketler önce gelir (bütçe üstü
 * gizlenmez, `overBudget` ile işaretlenir).
 */
export function rankMatches(candidates: Scored[], districtId: string, now = Date.now(), limit = 3, distances?: Distances, preference?: MatchPreference, preferredProviderIds: string[] = []): AssistantMatch[] {
  const preferred = new Set(preferredProviderIds);
  const slotted = candidates.filter(candidate => candidate.slot);
  const inWindowOnly = slotted.filter(candidate => candidate.slot!.inWindow === true);
  const timed = inWindowOnly.length ? inWindowOnly : slotted;
  const budget = preference?.maxPriceMinor ?? null;
  const within = budget ? timed.filter(candidate => price(candidate.offer) <= budget) : timed;
  const withSlot = within.length ? within : timed;
  if (!withSlot.length) return [];
  const weigh = (base: Record<"soon" | "rating" | "price" | "distance", number>) => {
    const key = preference?.priority;
    if (!key || !(key in base) || base[key] === 0) return base;
    const rest = Object.entries(base).filter(([k]) => k !== key);
    const total = rest.reduce((sum, [, v]) => sum + v, 0);
    return Object.fromEntries([[key, 0.6], ...rest.map(([k, v]) => [k, (v / total) * 0.4])]) as typeof base;
  };
  const plain = weigh({ soon: 0.45, rating: 0.3, price: 0.25, distance: 0 });
  const geo = weigh({ soon: 0.4, rating: 0.25, price: 0.2, distance: 0.15 });
  const minPrice = Math.min(...withSlot.map(candidate => price(candidate.offer)));
  const hours = (slot: Slot) => Math.max(0, (Date.parse(slot.starts_at) - now) / 3_600_000);
  const meters = (candidate: Scored) => distances?.get(candidate.offer.provider_id)?.meters ?? null;
  const known = withSlot.map(meters).filter((value): value is number => value != null);
  const useDistance = known.length > 0;
  const score = (candidate: Scored) => {
    const { offer, slot } = candidate;
    const soon = 1 - Math.min(hours(slot!), 72) / 72;
    const rating = offer.review_count > 0 && offer.rating ? Math.max(0, Math.min(1, (offer.rating - 3) / 2)) : 0.5;
    const cheap = minPrice / price(offer);
    // Yeniden rezervasyon: müşterinin daha önce iş yaptırdığı usta +0,2 (Urban Company "tercih motoru" bulgusu: tanıdık usta sadakati).
    const known = preferred.has(candidate.offer.provider_id) ? 0.2 : 0;
    if (!useDistance) return known + soon * plain.soon + rating * plain.rating + cheap * plain.price;
    const d = meters(candidate);
    const near = d == null ? 0.4 : 1 - Math.min(d, 20_000) / 20_000;
    return known + soon * geo.soon + rating * geo.rating + cheap * geo.price + near * geo.distance;
  };
  const sorted = [...withSlot].sort((a, b) => score(b) - score(a) || Date.parse(a.slot!.starts_at) - Date.parse(b.slot!.starts_at));
  const earliest = Math.min(...withSlot.map(candidate => Date.parse(candidate.slot!.starts_at)));
  const bestRated = Math.max(...withSlot.map(candidate => (candidate.offer.review_count > 0 ? candidate.offer.rating ?? 0 : 0)));
  const nearest = known.length > 1 ? Math.min(...known) : null;
  return sorted.slice(0, limit).map(candidate => {
    const { offer, service, slot } = candidate;
    const reasons: string[] = [];
    if (preferred.has(offer.provider_id)) reasons.push("Daha önce çalıştığın usta");
    if (nearest != null && meters(candidate) === nearest) reasons.push("En yakın");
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
      diagnostic: service.pricing_type === "DIAGNOSTIC_SERVICE",
      serviceSlug: service.slug,
      variantId: offer.variant_id,
      variantName: offer.variant_name,
      priceMinor: price(offer),
      durationMinutes: offer.duration_minutes,
      rating: offer.review_count > 0 ? offer.rating : null,
      reviewCount: offer.review_count,
      districtId,
      slot: { starts_at: slot!.starts_at, ends_at: slot!.ends_at },
      distance: distances?.get(offer.provider_id) ?? null,
      inWindow: slot!.inWindow ?? null,
      overBudget: budget != null && price(offer) > budget,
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
  /** Müşterinin konumu biliniyorsa ustalara uzaklık (gizlilik: yalnızca yuvarlı değer). */
  distancesFor?: (providerIds: string[]) => Promise<Distances>;
  /** "ucuz olsun", "en iyi puanlı", "bütçem 1500" gibi tercihler (bkz. match-preference). */
  preference?: MatchPreference;
  /** Müşterinin daha önce tamamlanmış sipariş verdiği ustalar (yeniden rezervasyon: tanıdık usta önce gelir). */
  preferredProviderIds?: string[];
  now?: number;
}): Promise<{ districtId: string | null; matches: AssistantMatch[] }> {
  const district = resolveDistrict(input.catalog.districts, input.district);
  if (!district) return { districtId: null, matches: [] };
  const candidates = candidateOffers({ category: input.category, text: input.text, districtId: district.id, catalog: input.catalog });
  if (!candidates.length) return { districtId: district.id, matches: [] };
  const [withSlots, distances] = await Promise.all([
    Promise.all(candidates.map(async candidate => ({ ...candidate, slot: await input.findSlot(candidate.offer.id, district.id).catch(() => null) }))),
    input.distancesFor ? input.distancesFor([...new Set(candidates.map(candidate => candidate.offer.provider_id))]).catch(() => undefined) : Promise.resolve(undefined),
  ]);
  return { districtId: district.id, matches: rankMatches(withSlots, district.id, input.now, 3, distances, input.preference, input.preferredProviderIds) };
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
