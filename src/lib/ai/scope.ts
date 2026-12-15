import type { AssistantAnalysis } from "@/lib/ai/assistant-schema";
import { detectCategory, hasEmergencySignal } from "@/lib/ai/fallback-analysis";
import type { FuwiLocale } from "@/lib/ai/locale";

/**
 * Kapsam dışı istekler (araç tamiri, evcil hayvan, yemek, ödev, sağlık, hukuk, seyahat…) yapay zekâya
 * gitmeden ve sağlayıcı durumundan bağımsız olarak aynı net cevabı alır: Fuwi ne yapamadığını ve ne
 * yapabildiğini söyler, "evin hangi bölümünde?" diye sormaz ve usta aramaz. Ev hizmeti sözcüğü
 * (tesisat, elektrik…) ya da acil işaret varsa bu kontrol devreye girmez; o mesajlar normal akışa gider.
 */

const fold = (value: string) =>
  value
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

type Topic = "vehicle" | "pet" | "food" | "study" | "health" | "legal" | "travel" | "beauty" | "device" | "finance";

// Sözcükler sadeleştirilmiş biçimde (aksansız, ı→i). Kısa kökler ev bağlamıyla çakışmasın diye
// açık ifadeler seçildi: "motor" tek başına yok (klima/kombi motoru), "araba motoru" var.
const topics: Array<[Topic, RegExp[]]> = [
  ["vehicle", [/\b(araba|arabam|arac|aracim|otomobil|kamyonet|motosiklet|motorsiklet|scooter)\w*/, /\b(lastik|egzoz|vites|debriyaj|fren balata|akü|aku)\b/, /oto\s*(tamir|servis|yikama|elektrik)/, /\b(car|vehicle|truck|motorcycle|tire|tyre|brake|mechanic)s?\b/, /(машин|автомоб|авто|шин|тормоз|механик)/, /(سيارة|سيارتي|ميكانيكي|اطارات|فرامل)/]],
  ["pet", [/\b(kopek|kopegim|kedi|kedim|hamster|evcil hayvan|veteriner|kedi mamasi|kopek mamasi)\w*/, /\b(dog|cat|puppy|kitten|vet|veterinar|pet\s?sit|dog\s?walk)\w*/, /(собак|кошк|кот\b|ветеринар|выгул)/, /(كلب|قطة|قطتي|بيطري)/]],
  ["food", [/\b(yemek siparis|pizza|hamburger|doner|lahmacun|kebap|restoran|lokanta|market siparis|yemeksepeti|trendyol yemek)\w*/, /\b(food delivery|order food|pizza|burger|restaurant|takeaway|groceries)\b/, /(заказать еду|доставка еды|пицц|ресторан)/, /(طلب طعام|توصيل طعام|بيتزا|مطعم)/]],
  ["study", [/\b(odev|odevim|sinav|tez|makale yaz|kod yaz|yazilim|python|javascript|ingilizce ceviri|ceviri yap|siir yaz|hikaye yaz|kompozisyon)\w*/, /\b(homework|essay|exam|thesis|write code|coding|translate this|poem)\b/, /(домашн|сочинен|экзамен|напиши код|перевед)/, /(واجب|امتحان|اكتب كود|ترجم)/]],
  ["health", [/\b(doktor|hastane|ilacim|ilac al|recete|atesim|basim agriyor|karnim agriyor|hasta oldum|psikolog|dis agrisi|eczane)\w*/, /\b(doctor|hospital|medicine|prescription|headache|fever|pharmacy|therapist)\b/, /(врач|больниц|лекарств|рецепт|температур|аптек)/, /(طبيب|مستشفى|دواء|صيدلية|حرارة)/]],
  ["legal", [/\b(avukat|dava ac|mahkeme|bosanma|icra|noter|vergi beyan|kira sozlesmesi hazirla|kiraci tahliye)\w*/, /\b(lawyer|attorney|lawsuit|court|divorce|notary)\b/, /(адвокат|юрист|суд\b|развод|нотариус)/, /(محامي|محكمة|دعوى|طلاق)/]],
  ["travel", [/\b(ucak bileti|otel rezervasyon|tatil paketi|vize basvuru|pasaport|otobus bileti|rent a car|araba kirala)\w*/, /\b(flight|hotel booking|vacation|holiday package|visa|passport|bus ticket)\b/, /(авиабилет|отель|отпуск|виза|паспорт)/, /(تذكرة طيران|حجز فندق|تأشيرة|جواز)/]],
  ["beauty", [/\b(kuafor|berber|manikur|pedikur|sac boya|makyaj|masaj|estetik|lazer epilasyon|guzellik salonu)\w*/, /\b(hairdresser|barber|manicure|pedicure|makeup|massage|beauty salon)\b/, /(парикмахер|маникюр|макияж|массаж)/, /(حلاق|مانيكير|مكياج|مساج)/]],
  ["device", [/\b(telefon tamir|telefonum kirildi|ekran degis|laptop tamir|bilgisayar tamir|bilgisayarim acilmiyor|playstation|tablet tamir|yazici tamir)\w*/, /\b(phone repair|screen replacement|laptop repair|computer repair|printer repair)\b/, /(ремонт телефон|ремонт ноутбук|ремонт компьютер)/, /(تصليح هاتف|تصليح لابتوب|تصليح كمبيوتر)/]],
  ["finance", [/\b(kredi cek|kredi karti basvuru|borsa|hisse|bitcoin|kripto|doviz al|yatirim tavsiye|sigorta yaptir)\w*/, /\b(loan|credit card application|stocks|bitcoin|crypto|investment advice|insurance quote)\b/, /(кредит|акци|биткоин|крипто|страховк)/, /(قرض|اسهم|بيتكوين|تأمين)/]],
];

const topicLabel: Record<FuwiLocale, Record<Topic, string>> = {
  tr: { vehicle: "araç tamiri", pet: "evcil hayvan işleri", food: "yemek siparişi", study: "ödev ve yazı işleri", health: "sağlık konuları", legal: "hukuki konular", travel: "seyahat ve bilet", beauty: "güzellik ve bakım hizmetleri", device: "telefon ve bilgisayar tamiri", finance: "finans ve yatırım" },
  en: { vehicle: "car repair", pet: "pet care", food: "food delivery", study: "homework and writing", health: "health questions", legal: "legal matters", travel: "travel and tickets", beauty: "beauty services", device: "phone and computer repair", finance: "finance and investing" },
  ru: { vehicle: "ремонт автомобилей", pet: "уход за животными", food: "доставка еды", study: "домашние задания и тексты", health: "вопросы здоровья", legal: "юридические вопросы", travel: "путешествия и билеты", beauty: "салонные услуги", device: "ремонт телефонов и компьютеров", finance: "финансы и инвестиции" },
  ar: { vehicle: "إصلاح السيارات", pet: "رعاية الحيوانات الأليفة", food: "طلب الطعام", study: "الواجبات والكتابة", health: "المسائل الصحية", legal: "المسائل القانونية", travel: "السفر والتذاكر", beauty: "خدمات التجميل", device: "إصلاح الهواتف والحواسيب", finance: "المال والاستثمار" },
};

const scopeCopy: Record<FuwiLocale, { summary: (topic: string) => string; issue: string }> = {
  tr: {
    summary: topic => `Ben FUWU'nun ev asistanıyım; ${topic} konusunda yardımcı olamıyorum. Evde tesisat, elektrik, temizlik, boya, mobilya montajı, klima ve beyaz eşya, çilingir, nakliye, halı yıkama ya da bahçe işi varsa anlat, hemen bakayım.`,
    issue: "Ev hizmeti dışında bir istek",
  },
  en: {
    summary: topic => `I'm FUWU's home assistant, so I can't help with ${topic}. If you need plumbing, electrical work, cleaning, painting, furniture assembly, AC or appliance service, a locksmith, moving, carpet cleaning or garden work at home, tell me and I'll sort it out.`,
    issue: "Request outside home services",
  },
  ru: {
    summary: topic => `Я домашний помощник FUWU, поэтому не могу помочь с темой «${topic}». Если дома нужны сантехник, электрик, уборка, покраска, сборка мебели, ремонт кондиционера или техники, вскрытие замка, переезд, чистка ковров или работы в саду — расскажите, и я подберу решение.`,
    issue: "Запрос вне домашних услуг",
  },
  ar: {
    summary: topic => `أنا مساعد FUWU المنزلي، لذلك لا أستطيع المساعدة في ${topic}. إذا احتجت في المنزل إلى سباكة أو كهرباء أو تنظيف أو دهان أو تركيب أثاث أو صيانة مكيف وأجهزة أو فتح أقفال أو نقل أثاث أو غسيل سجاد أو أعمال حديقة، أخبرني وسأساعدك فوراً.`,
    issue: "طلب خارج الخدمات المنزلية",
  },
};

/** Mesaj ev hizmeti anlatmıyorsa ve açıkça başka bir alana giriyorsa o alanı döndürür. */
export function detectOutOfScope(message: string): Topic | null {
  const text = message.trim();
  if (!text || hasEmergencySignal(text) || detectCategory(text) !== "unknown") return null;
  const folded = fold(text);
  for (const [topic, patterns] of topics) if (patterns.some(pattern => pattern.test(folded))) return topic;
  return null;
}

/** Kapsam dışı istek için sabit, dile uygun yanıt: usta aranmaz, soru sorulmaz. */
export function outOfScopeAnalysis(topic: Topic, locale: FuwiLocale = "tr"): AssistantAnalysis {
  const copy = scopeCopy[locale] ?? scopeCopy.tr;
  const label = (topicLabel[locale] ?? topicLabel.tr)[topic];
  return {
    summary: copy.summary(label),
    likelyIssue: copy.issue,
    category: "unknown",
    urgency: "low",
    confidence: 0.85,
    safeFirstSteps: [],
    avoidDoing: [],
    professionalNeeded: false,
    emergencyMessage: null,
    followUpQuestions: [],
    providerSearchRecommended: false,
  };
}
