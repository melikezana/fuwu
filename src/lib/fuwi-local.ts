import { startingPrice, type Catalog } from "./catalog";
import type { FuwiResponse } from "./fuwi";
import { fold, matchProblem, smartSearch } from "./search";

// Fuwi'nin cihazdaki aklı: demo modunda ve yapay zekâya ulaşılamadığında da yönlendirir.
// Acil durumları önce yakalar, "usta olmak istiyorum" gibi akış isteklerini adım adım anlatır,
// arızayı günlük dilden kategoriye eşleyip sabit fiyatlı hizmetleri önerir.
export type FuwiAction = { type: "provider_application" | "orders" | "explore"; label: string };
export type FuwiReply = FuwiResponse & { action?: FuwiAction };

const base = { likelyIssue: "", category: "unknown", urgency: "low" as const, safeFirstSteps: [] as string[], avoidDoing: [] as string[], professionalNeeded: false, emergencyMessage: null as string | null, followUpQuestions: [] as string[] };
const make = (summary: string, extra: Partial<FuwiResponse["analysis"]> = {}, more: Partial<FuwiReply> = {}): FuwiReply => ({ analysis: { ...base, summary, ...extra }, services: [], conversationId: null, degraded: true, ...more });

export const providerIntent = (text: string) => {
  const t = fold(text);
  return [/usta (olmak|olabilir|olucam|olacagim|olarak (calis|kayit|basvur))/, /\busta ol\b/, /(usta|esnaf|hizmet veren|teknisyen) (basvuru|kaydi|kayit)/, /fuwu'?(da|ya) (calis|is yap|hizmet ver|kayit)/, /hizmet vermek istiyorum/, /(is|musteri) almak istiyorum/].some((r) => r.test(t));
};

export function localFuwi(message: string, catalog: Catalog | null): FuwiReply {
  const t = fold(message);
  if (/gaz (koku|kacak)|dogalgaz koku|koku geliyor.*gaz/.test(t)) {
    return make("", { urgency: "emergency", emergencyMessage: "Gaz kokusu varsa: vanayı kapat, elektrik düğmelerine ve çakmağa dokunma, pencereleri aç, binayı terk et ve hemen 187'yi ara. Güvendeyken buradan tesisatçı ayarlayabiliriz." });
  }
  if (/yangin|alev|duman cik|yaniyor/.test(t)) {
    return make("", { urgency: "emergency", emergencyMessage: "Ateş ya da duman varsa sigortayı indir, alanı terk et ve hemen 112'yi ara. Güvendeyken elektrikçi ayarlayabiliriz." });
  }
  if (providerIntent(message)) {
    return make("Başvuru 3 adım: bilgilerin, belgelerin, Face ID. Başlayalım.", { likelyIssue: "Usta başvurusu" }, { action: { type: "provider_application", label: "Başvuruya başla" } });
  }
  if (/siparis(im)? (nerede|ne durumda|takip)|usta(m)? (nerede|gelmedi|gec kaldi)/.test(t)) {
    return make("Durum, ustanın konumu ve kapı kodu Siparişlerim'de.", {}, { action: { type: "orders", label: "Siparişlerimi aç" } });
  }
  if (/usta(m|mi|ya|yla|yi)? ?(ara|arama|yaz|mesaj|iletisim|numara|telefon)|(ara|mesaj at|yaz|ulas).{0,12}usta/.test(t)) {
    return make("Sipariş ekranından yaz ya da ara. Numaran gizli kalır.", {}, { action: { type: "orders", label: "Siparişlerimi aç" } });
  }
  if (/puan|degerlendir|yorum/.test(t)) {
    return make("İş bitince sen ustayı, usta seni puanlar. Puanın Hesabım'da.");
  }
  if (/iptal|vazgec|iade/.test(t)) {
    return make("İş başlayana kadar iptal ücretsiz. Siparişi açıp \"Siparişi iptal et\"e dokun.", {}, { action: { type: "orders", label: "Siparişlerimi aç" } });
  }
  if (/kapi kodu|kod gelmedi|kod nedir|konum neden/.test(t)) {
    return make("Kod, usta yanına gelince sipariş ekranında belirir. Yalnızca yanındaki ustaya söyle.");
  }
  if (/odeme|para|guvence|guvenli mi|komisyon/.test(t)) {
    return make("Ödeme iş bitince: nakit ya da ustanın IBAN’ı. İş bitmeden ödeme yapma.");
  }
  const problems = matchProblem(message);
  const services = catalog ? smartSearch(catalog, message).slice(0, 3) : [];
  if (problems.length || services.length) {
    const p = problems[0];
    return make(
      p ? `${p.label.charAt(0).toLocaleUpperCase("tr-TR")}${p.label.slice(1)} işi.${services.length ? " Uygun hizmetler aşağıda." : " Bu hizmet yakında açılıyor."}` : "Uygun hizmetler:",
      { likelyIssue: p?.label ?? "", professionalNeeded: true, safeFirstSteps: [] },
      { services: services.map((s) => ({ id: s.id, name: s.name, description: s.description, startingPriceMinor: catalog ? startingPrice(catalog, s.id) : null, offerCount: 1 })) },
    );
  }
  return make("Ne bozuldu? Bir cümle yeter.", { followUpQuestions: ["Ne bozuldu?"] });
}
