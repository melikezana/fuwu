import type { PublicOffer } from "@/lib/commerce/types";
import { createAbsoluteUrl, seoConfig } from "@/lib/seo";

/**
 * Yerel arama görünürlüğü (ör. "Kadıköy ev temizliği"). Türkiye'de ev hizmeti talebinin büyük kısmı
 * "ilçe + hizmet" aramasıyla başlar. Her hizmet ve ilçe için açılış sayfası üretilir; ama yalnızca o
 * ilçede gerçekten satın alınabilir bir teklif varsa arama motoruna açılır (boş "kapı sayfası" cezası
 * riskine girilmez). Usta arzı büyüdükçe dizine eklenen sayfa sayısı kendiliğinden artar.
 *
 * Fiyat, puan ve usta sayısı yalnızca gerçek verilerden gelir; hiçbir değer uydurulmaz.
 */

export type SeoService = { id: string; slug: string; name: string; description: string; scope: string; exclusions?: string | null };
export type SeoDistrict = { id: string; name: string; slug?: string | null };

export const ISTANBUL = "İstanbul";

/**
 * Türkçe bulunma eki: Kadıköy'de, Üsküdar'da, Beşiktaş'ta, Fatih'te, Beyoğlu'nda, Zeytinburnu'nda.
 * Ünlü uyumu (son ünlü), ünsüz benzeşmesi (fıstıkçı şahap) ve iyelikli birleşik adlar (-oğlu, -burnu, -düzü).
 */
export function locative(name: string) {
  const lower = name.toLocaleLowerCase("tr-TR");
  const vowels = lower.match(/[aıoueiöü]/g) ?? ["a"];
  const back = "aıou".includes(vowels[vowels.length - 1]);
  const last = lower[lower.length - 1] ?? "";
  if (/(oğlu|burnu|düzü)$/.test(lower)) return `${name}'n${back ? "da" : "de"}`;
  const consonant = "fstkçşhp".includes(last) ? "t" : "d";
  return `${name}'${consonant}${back ? "a" : "e"}`;
}

const offerPrice = (offer: PublicOffer) => offer.customer_price_minor ?? offer.price_minor;

export function offersFor(offers: PublicOffer[], serviceId: string, districtId?: string) {
  return offers.filter(offer => offer.service_id === serviceId && (!districtId || offer.district_ids.includes(districtId)));
}

/** "En düşük fiyat" yalnızca gerçek tekliflerden; teklif yoksa null. */
export function priceFromMinor(offers: PublicOffer[]) {
  const prices = offers.map(offerPrice).filter(price => Number.isFinite(price) && price > 0);
  return prices.length ? Math.min(...prices) : null;
}

export function providerCount(offers: PublicOffer[]) {
  return new Set(offers.map(offer => offer.provider_id)).size;
}

export function formatTl(minor: number) {
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(Math.round(minor / 100));
}

/** Bu hizmetin satın alınabildiği ilçeler (dizine eklenecek yerel sayfalar). */
export function servedDistricts(offers: PublicOffer[], serviceId: string, districts: SeoDistrict[]) {
  const ids = new Set(offersFor(offers, serviceId).flatMap(offer => offer.district_ids));
  return districts.filter(district => ids.has(district.id) && district.slug);
}

export function localTitle(service: SeoService, district: SeoDistrict | null, priceFrom: number | null) {
  const place = district ? district.name : ISTANBUL;
  const price = priceFrom ? ` · ${formatTl(priceFrom)} TL'den başlayan sabit fiyat` : " · Sabit fiyat, anında randevu";
  return `${place} ${service.name}${price} | FUWU`;
}

export function localDescription(service: SeoService, district: SeoDistrict | null, offers: PublicOffer[]) {
  const place = district ? district.name : ISTANBUL;
  const count = providerCount(offers);
  const price = priceFromMinor(offers);
  const supply = count ? `${locative(place)} ${count} onaylı usta, ` : "";
  const from = price ? `${formatTl(price)} TL'den başlayan net fiyatla ` : "net fiyatla ";
  return `${supply}${service.name.toLocaleLowerCase("tr-TR")} hizmetini ${from}online al. Paketini seç, ustanın boş saatinden randevunu ayırt; teklif beklemek yok.`.slice(0, 300);
}

export type FaqItem = { question: string; answer: string };

export function localFaq(service: SeoService, district: SeoDistrict | null, offers: PublicOffer[]): FaqItem[] {
  const place = district ? district.name : ISTANBUL;
  const name = service.name.toLocaleLowerCase("tr-TR");
  const price = priceFromMinor(offers);
  const count = providerCount(offers);
  const faq: FaqItem[] = [
    {
      question: `${locative(place)} ${name} ücreti ne kadar?`,
      answer: price
        ? `${locative(place)} ${name} FUWU'da ${formatTl(price)} TL'den başlıyor. Fiyatı usta belirler, ödeme adımında tutar net görünür; sonradan sürpriz ek ücret çıkmaz. Kapsam dışı ek iş olursa önce senin onayın alınır.`
        : `FUWU'da ${name} fiyatını usta belirler ve sipariş öncesinde net görünür. ${place} için fiyatlar ustalar katıldıkça yayınlanır.`,
    },
    { question: `${service.name} hizmetine neler dahil?`, answer: service.scope || service.description },
    {
      question: `${locative(place)} ${name} için usta ne zaman gelir?`,
      answer: count
        ? `Randevu saatini ustanın takviminden sen seçersin; aynı gün ya da ileri bir tarih seçebilirsin. Usta yola çıkınca bildirim alırsın, yaklaşırken haritada takip edebilirsin.`
        : `${place} bölgesinde ustalarımız katıldıkça randevu saatleri açılır. Haber ver seçeneğiyle ilk açılan saatten haberin olur.`,
    },
    { question: "Ustalar nasıl seçiliyor?", answer: "Ustalar kimlik ve mesleki belge kontrolünden geçer. İşe başlarken kimlik doğrulaması yapılır, iş bitince müşteri puanı ve yorumu herkese açık olur." },
  ];
  if (service.exclusions) faq.splice(2, 0, { question: "Hangi işler hizmete dahil değil?", answer: service.exclusions });
  return faq.map(item => ({ question: item.question.slice(0, 200), answer: item.answer.slice(0, 600) }));
}

export function localPath(service: SeoService, district: SeoDistrict | null) {
  return district?.slug ? `/services/${service.slug}/${district.slug}` : `/services/${service.slug}`;
}

/** schema.org Service + Offer + FAQ + Breadcrumb. Yalnızca gerçek veriden. */
export function localJsonLd(service: SeoService, district: SeoDistrict | null, offers: PublicOffer[]) {
  const url = createAbsoluteUrl(localPath(service, district));
  const price = priceFromMinor(offers);
  const area = district
    ? { "@type": "AdministrativeArea", name: `${district.name}, ${ISTANBUL}` }
    : { "@type": "City", name: ISTANBUL };
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Service",
      "@id": `${url}#service`,
      name: district ? `${district.name} ${service.name}` : service.name,
      serviceType: service.name,
      description: (service.description || service.scope).slice(0, 500),
      url,
      areaServed: area,
      provider: { "@type": "Organization", name: seoConfig.brandName, url: seoConfig.siteUrl },
      ...(price ? { offers: { "@type": "AggregateOffer", priceCurrency: "TRY", lowPrice: (price / 100).toFixed(2), offerCount: offers.length, availability: "https://schema.org/InStock" } } : {}),
    },
    {
      "@type": "FAQPage",
      mainEntity: localFaq(service, district, offers).map(item => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })),
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Hizmetler", item: createAbsoluteUrl("/services") },
        { "@type": "ListItem", position: 2, name: service.name, item: createAbsoluteUrl(`/services/${service.slug}`) },
        ...(district ? [{ "@type": "ListItem", position: 3, name: district.name, item: url }] : []),
      ],
    },
  ];
  return { "@context": "https://schema.org", "@graph": graph };
}

/** <script type="application/ld+json"> içine güvenle konacak metin: "</script>" kaçışı engellenir. */
export function safeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
