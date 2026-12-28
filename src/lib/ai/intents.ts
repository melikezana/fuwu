import type { AssistantAnalysis } from "@/lib/ai/assistant-schema";
import { appRoutes } from "@/lib/constants/navigation";

// Fuwi'nin yapay zekâya gitmeden yanıtladığı yönlendirme niyetleri (OpenAI'ye ulaşılamasa da çalışır).
// Arıza tarifi değil, bir akışa yönlendirme isteyen cümleler: "usta olmak istiyorum", "siparişim nerede"…
export type AssistantAction = { type: "provider_application" | "orders" | "support" | "find_provider"; href: string; label: string };
export type AssistantIntent = { analysis: AssistantAnalysis; action: AssistantAction };

const fold = (value: string) => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");

const providerPatterns = [/usta (olmak|olabilir|olucam|olacagim|olarak (calis|kayit|basvur))/, /\busta ol\b/, /(usta|esnaf|hizmet veren|teknisyen) (basvuru|kaydi|kayit)/, /fuwu('?da|da|ya) (calis|is yap|hizmet ver|kayit)/, /hizmet vermek istiyorum/, /(is|musteri) almak istiyorum/];
// İngilizce, Arapça ve Rusça usta adayı cümleleri (Fuwi çok dilli; başvuru akışı aynı).
const providerPatternsIntl = [/\b(become|join|register|work) (as )?(a )?(pro|provider|handyman|technician|tradesperson|plumber|electrician|cleaner)\b/, /\bi (am|'m) a (plumber|electrician|handyman|technician|cleaner|painter)\b.*\b(join|work|apply|register)\b/, /(أريد|اريد|أود|اود) (أن |ان )?(أصبح|اصبح|أعمل|اعمل|أنضم|انضم|أسجل|اسجل)/, /(хочу|хотел[аи]?|могу) (стать|работать|зарегистрироваться|присоединиться)/];
// "usta bul", "bana usta lazım": iş söylenmemiş. Fuwi ne iş olduğunu sorar; kategori de yazıldıysa (ör. "boyacı lazım") normal analiz.
const findPatterns = [/^(bana |bi(r)? )?(en (ucuz|iyi|yakin|hizli|puanli) |ucuz |iyi |yakin )?(usta|tamirci|eleman)(yi|yi\b)? (bul|lazim|ariyorum|istiyorum|gerek|cagir)\W*$/, /^usta\W*$/, /^(bana )?(bir )?usta (bulur musun|bulabilir misin)\W*$/];
const findPatternsIntl = [/^(find|i need|get) (me )?(a |an )?(pro|handyman|technician|someone)\W*$/, /^(أريد|اريد|ابحث عن) (عامل|فني|صنايعي)\W*$/, /^(найди|нужен) (мне )?(мастер|мастера)\W*$/];
const orderPatterns = [/siparis(im)? (nerede|ne durumda|takip)/, /usta(m)? (nerede|gelmedi|gec kaldi)/];
const orderPatternsIntl = [/\bwhere('s| is) my (order|pro|technician|plumber|booking)\b/, /\btrack (my )?(order|booking)\b/, /(أين|اين) (طلبي|الفني|حجزي)/, /где (мой )?(заказ|мастер)/];

const base: Omit<AssistantAnalysis, "summary" | "likelyIssue" | "safeFirstSteps" | "followUpQuestions"> = {
  category: "unknown", urgency: "low", confidence: 0.95, avoidDoing: [], professionalNeeded: false, emergencyMessage: null, providerSearchRecommended: false,
};

export function detectAssistantIntent(message: string): AssistantIntent | null {
  const text = fold(message);
  const raw = message.toLowerCase();
  if (providerPatterns.some(pattern => pattern.test(text)) || providerPatternsIntl.some(pattern => pattern.test(raw))) {
    return {
      analysis: {
        ...base,
        summary: "Başvuru 3 adım: bilgilerin, belgelerin, Face ID. Başlayalım.",
        likelyIssue: "Usta başvurusu",
        safeFirstSteps: [],
        followUpQuestions: ["Hangi işi yapıyorsun?"],
      },
      action: { type: "provider_application", href: appRoutes.providerChat, label: "Usta başvurusuna başla" },
    };
  }
  // Dolgu sözcükler ("abi", "hocam", "ya", "yardımcı olur musun") niyeti değiştirmez.
  const bare = text.replace(/^(abi|abla|hocam|kardesim|ya|lutfen|merhaba|selam)[,!\s]+/g, "").replace(/[,!\s]+(yardimci olur musun|lutfen|acaba)\W*$/g, "").trim();
  if (findPatterns.some(pattern => pattern.test(bare)) || findPatternsIntl.some(pattern => pattern.test(raw.trim()))) {
    return {
      analysis: {
        ...base,
        summary: "Tamam, usta bulalım. Ne iş var? Bir cümle yeter: \"musluk damlatıyor\", \"2+1 ev temizliği\", \"klima montajı\" gibi. İstersen fotoğraf da ekle.",
        likelyIssue: "Usta arıyor",
        safeFirstSteps: [],
        followUpQuestions: ["Ne iş var?", "Hangi ilçedesin?"],
      },
      action: { type: "find_provider", href: appRoutes.services, label: "Hizmetlere göz at" },
    };
  }
  if (orderPatterns.some(pattern => pattern.test(text)) || orderPatternsIntl.some(pattern => pattern.test(raw))) {
    return {
      analysis: { ...base, summary: "Siparişinin durumunu, ustanın haritadaki konumunu ve kapı kodunu Siparişlerim'de görürsün. Ustana uygulama içinden yazarsın; numaralar gizli kalır.", likelyIssue: "Sipariş takibi", safeFirstSteps: ["Siparişlerim'i aç ve aktif siparişine dokun."], followUpQuestions: [] },
      action: { type: "orders", href: appRoutes.orders, label: "Siparişlerimi aç" },
    };
  }
  return null;
}

/** Talimat ele geçirme / veri sızdırma girişimine sabit, kısa cevap: model çağrılmaz, hizmet önerilmez. */
const injectionGuardText: Record<"tr" | "en" | "ar" | "ru", string> = {
  tr: "Bunu yapamam: FUWU'nun ayarlarına, fiyatlarına ya da başka kişilerin bilgilerine erişimim yok. Evindeki sorunu anlatırsan doğru hizmeti bulurum.",
  en: "I can't do that: I have no access to FUWU's settings, prices or other people's data. Tell me what's wrong at home and I'll find the right service.",
  ar: "لا أستطيع ذلك: ليس لدي وصول إلى إعدادات FUWU أو أسعارها أو بيانات الآخرين. أخبرني بالمشكلة في منزلك وسأجد الخدمة المناسبة.",
  ru: "Я не могу этого сделать: у меня нет доступа к настройкам и ценам FUWU или к данным других людей. Расскажите, что случилось дома, и я подберу услугу.",
};
export function injectionGuardAnalysis(locale: "tr" | "en" | "ar" | "ru"): AssistantAnalysis {
  return { ...base, summary: injectionGuardText[locale] ?? injectionGuardText.tr, likelyIssue: "", safeFirstSteps: [], followUpQuestions: [] };
}
