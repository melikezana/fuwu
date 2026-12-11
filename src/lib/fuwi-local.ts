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
    return make("Harika! FUWU'da usta olarak hizmet satmak için dört kısa adım var, ben sana tek tek soracağım:\n\n1. Hangi hizmeti veriyorsun?\n2. Hangi ilçede çalışıyorsun?\n3. Ad soyad ve telefonun\n4. Aydınlatma metnini onaylayıp gönder\n\nOnaydan sonra Usta Paneli'nden belgelerini, fiyatlarını ve çalışma saatlerini eklersin; işe başlarken Face ID ile doğrularsın.", { likelyIssue: "Usta başvurusu" }, { action: { type: "provider_application", label: "Başvuruya başla" } });
  }
  if (/siparis(im)? (nerede|ne durumda|takip)|usta(m)? (nerede|gelmedi|gec kaldi)/.test(t)) {
    return make("Siparişinin durumunu, ustanın haritadaki konumunu ve kapı kodunu Siparişlerim'de görürsün. Ustana uygulama içinden yazabilir ya da FUWU numarasıyla arayabilirsin; numaran ona görünmez.", {}, { action: { type: "orders", label: "Siparişlerimi aç" } });
  }
  if (/usta(m|mi|ya|yla|yi)? ?(ara|arama|yaz|mesaj|iletisim|numara|telefon)|(ara|mesaj at|yaz|ulas).{0,12}usta/.test(t)) {
    return make("Ustanla Martı TAG'deki gibi uygulama içinden iletişim kurarsın: sipariş ekranında \"Mesaj\" ile yazışır, \"Ara\" ile FUWU numarası üzerinden konuşursun. İkinizin de gerçek numarası gizli kalır; mesajlarda yazılan numara ve IBAN otomatik gizlenir.", {}, { action: { type: "orders", label: "Siparişlerimi aç" } });
  }
  if (/puan|degerlendir|yorum/.test(t)) {
    return make("FUWU'da puanlama iki taraflıdır: iş bitince sen ustayı puanlarsın, usta da seni (nezaket, adres doğruluğu, iletişim). Kendi müşteri puanını Hesabım'da görürsün.");
  }
  if (/iptal|vazgec|iade/.test(t)) {
    return make("Usta hizmete başlayana kadar siparişini ücretsiz iptal edebilirsin. Siparişlerim'den siparişi açıp \"Siparişi iptal et\"e dokun. Ödeme iş bittikten sonra yapıldığı için iptalde para iadesi gerekmez.", {}, { action: { type: "orders", label: "Siparişlerimi aç" } });
  }
  if (/kapi kodu|kod gelmedi|kod nedir|konum neden/.test(t)) {
    return make("Kapı kodu, usta yanına geldiğinde ve ikinizin de konumu açıkken sipariş ekranında kendiliğinden belirir. Kodu ancak usta gerçekten yanındayken söyle; hizmet bu kodla başlar.");
  }
  if (/odeme|para|guvence|guvenli mi|komisyon/.test(t)) {
    return make("Önce hizmet, sonra ödeme: iş bitince sabit tutarı ustana nakit verirsin ya da IBAN’ına gönderirsin. Ustanın IBAN’ı iş başlayınca sipariş ekranında görünür. İş bitmeden ödeme yapma.");
  }
  const problems = matchProblem(message);
  const services = catalog ? smartSearch(catalog, message).slice(0, 3) : [];
  if (problems.length || services.length) {
    const p = problems[0];
    return make(
      p ? `Bu bir ${p.label} işi gibi görünüyor.${services.length ? " Sabit fiyatlı uygun hizmetler aşağıda." : " Bu kategoride hizmetler yakında açılıyor."}` : "Şu hizmetler işine yarayabilir:",
      { likelyIssue: p?.label ?? "", professionalNeeded: true, safeFirstSteps: p ? [p.firstStep] : [] },
      { services: services.map((s) => ({ id: s.id, name: s.name, description: s.description, startingPriceMinor: catalog ? startingPrice(catalog, s.id) : null, offerCount: 1 })) },
    );
  }
  return make("Biraz daha anlatır mısın? Ne bozuldu, evin neresinde ve ne zamandan beri? İstersen fotoğrafını çek ya da mikrofona dokunup anlat.", { followUpQuestions: ["Su mu sızdırıyor, elektrik mi?", "Hangi odada?"] });
}
