import type { Catalog } from "./catalog";
import { demoSlots } from "./demo";
import { addDays, clock, istanbulDay } from "./format";
import { askFuwi, type FuwiResponse, type FuwiTurn } from "./fuwi";
import { localFuwi, providerIntent } from "./fuwi-local";
import { emergencyIntentIntl, HOME_TEXT, intlCode, proIntentIntl, reasonText, turkishHint, type FuwiLang } from "./lang";
import { smartSearch } from "./search";
import type { Slot } from "./types";

// Fuwi'nin "en iyisi hazır" kartı: sitedeki ile aynı uç (/api/ai-assistant/analyze, ilçeyle birlikte).
// Sunucu, sorunla en ilgili hizmetten ilçene hizmet veren ustaları en yakın saat, puan ve fiyata göre sıralar.
// Demo modunda (Supabase bağlı değilken) aynı kart örnek katalogla cihazda hazırlanır; gerçek sipariş alınmaz.

export type Match = {
  offerId: string;
  providerId: string;
  providerName: string;
  profileImageUrl: string | null;
  serviceId: string;
  serviceName: string;
  variantName: string | null;
  priceMinor: number;
  rating: number | null;
  reviewCount: number;
  districtId: string;
  slot: Slot | null;
  reasons: string[];
  /** Müşterinin konumundan yaklaşık uzaklık; approx: ustanın çalışma noktası yok, ilçe merkezinden. */
  distance?: { meters: number; approx: boolean } | null;
  /** İstenen zaman aralığında mı ("yarın akşam"); tercih yoksa null. */
  inWindow?: boolean | null;
};

export type MatchReply =
  | { kind: "emergency"; text: string }
  | { kind: "usta" }
  | { kind: "result"; title: string; best: Match; others: Match[] }
  | { kind: "services"; title: string; services: { id: string; name: string; startingPriceMinor: number | null }[] }
  | { kind: "text"; text: string };

/** "Bugün 17:00", "Tomorrow 09:00", "8 дек. 10:00"… (İstanbul saati, seçilen dilde). */
export function slotLabel(iso: string, now = new Date(), lang: FuwiLang = "tr"): string {
  const today = istanbulDay(now);
  const day = istanbulDay(new Date(iso));
  const text = HOME_TEXT[lang];
  if (day === today) return `${text.today} ${clock(iso)}`;
  if (day === addDays(today, 1)) return `${text.tomorrow} ${clock(iso)}`;
  const date = new Intl.DateTimeFormat(intlCode(lang), { timeZone: "Europe/Istanbul", day: "numeric", month: "short" }).format(new Date(iso));
  return `${date} ${clock(iso)}`;
}

const localized = (matches: Match[], lang: FuwiLang) => matches.map((m) => ({ ...m, reasons: m.reasons.map((r) => reasonText(lang, r)) }));

function shape(response: FuwiResponse & { matches?: Match[]; action?: { type?: string } }, districtName: string, lang: FuwiLang): MatchReply {
  const text = HOME_TEXT[lang];
  // Yapay zekâya ulaşılamayınca kural tabanlı yanıt Türkçe gelir; başka dilde yalnızca eşleşme ve kalıp metinler kullanılır.
  const turkishOnly = response.degraded && lang !== "tr";
  const analysis = turkishOnly ? { ...response.analysis, summary: "", likelyIssue: "", emergencyMessage: null, followUpQuestions: [] } : response.analysis;
  if (analysis.urgency === "emergency") return { kind: "emergency", text: analysis.emergencyMessage || text.emergency };
  if (response.action?.type === "provider_application") return { kind: "usta" };
  const issue = (analysis.likelyIssue || "").replace(/[.\s]+$/, "").replace(/^./, (c) => c.toLocaleUpperCase("tr"));
  const matches = localized((response.matches ?? []).filter((m) => m.slot), lang);
  if (matches.length) return { kind: "result", title: issue ? `${issue}. ${text.bestReady}` : text.bestReady, best: matches[0], others: matches.slice(1, 3) };
  if (response.services?.length) {
    return { kind: "services", title: `${issue || text.services}. ${text.noSlot(districtName)}`, services: response.services.slice(0, 3) };
  }
  return { kind: "text", text: analysis.followUpQuestions?.[0] || analysis.summary || text.followUp };
}

/** Demo: örnek katalogdan, en ilgili hizmetin en yakın örnek saati. */
function demoMatch(message: string, catalog: Catalog, districtId: string, lang: FuwiLang): MatchReply {
  const text = HOME_TEXT[lang];
  const local = localFuwi(message, catalog);
  if (emergencyIntentIntl(message)) return { kind: "emergency", text: text.emergency };
  if (local.analysis.urgency === "emergency") return { kind: "emergency", text: lang === "tr" ? local.analysis.emergencyMessage ?? text.emergency : text.emergency };
  if (providerIntent(message) || proIntentIntl(message)) return { kind: "usta" };
  const services = smartSearch(catalog, lang === "tr" ? message : turkishHint(message)).slice(0, 2);
  const today = istanbulDay();
  const matches: Match[] = services.flatMap((service) => catalog.offers
    .filter((o) => o.service_id === service.id && (!o.district_ids.length || o.district_ids.includes(districtId)))
    .map((o) => {
      const slot = [0, 1, 2].map((d) => demoSlots(addDays(today, d), o.duration_minutes)[0]).find(Boolean) ?? null;
      return { offerId: o.id, providerId: o.provider_id, providerName: o.provider_name, profileImageUrl: o.profile_image_url, serviceId: service.id, serviceName: service.name, variantName: o.variant_name, priceMinor: o.customer_price_minor, rating: null, reviewCount: 0, districtId, slot, reasons: ["En erken müsait"] };
    }))
    .filter((m) => m.slot);
  if (matches.length) {
    const issue = lang === "tr" ? (local.analysis.likelyIssue || services[0]?.name || "").replace(/[.\s]+$/, "").replace(/^./, (c) => c.toLocaleUpperCase("tr")) : "";
    return { kind: "result", title: issue ? `${issue}. ${text.bestReady}` : text.bestReady, best: localized(matches, lang)[0], others: localized(matches.slice(1, 3), lang) };
  }
  return { kind: "text", text: lang === "tr" ? local.analysis.summary : text.followUp };
}

export async function askMatch(input: { message: string; districtId: string; catalog: Catalog; history: FuwiTurn[]; lang?: FuwiLang; point?: { lat: number; lng: number } | null }): Promise<MatchReply> {
  const lang = input.lang ?? "tr";
  const district = input.catalog.districts.find((d) => d.id === input.districtId);
  if (input.catalog.demo) return demoMatch(input.message, input.catalog, input.districtId, lang);
  const response = (await askFuwi({ message: input.message, history: input.history, conversationId: null, district: district?.name ?? null, locale: lang, point: input.point ?? null })) as FuwiResponse & { matches?: Match[]; action?: { type?: string } };
  return shape(response, district?.name ?? HOME_TEXT[lang].thisDistrict, lang);
}
