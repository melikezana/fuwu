import type { FuwiLocale } from "@/lib/ai/locale";

/**
 * Kapsam dışı istek tespiti. Fuwi yalnızca evle ilgili hizmetlerde yardımcı olur; araba, yazılım, ödev,
 * evcil hayvan bakımı, düğün, sağlık, hukuk gibi isteklerde "biraz daha ayrıntı yaz" diye oyalamak ya da
 * usta aramak yerine net ve kibar bir kapsam cevabı verir. Kural tabanlı yedek, model çıktısı ve istek
 * girişinde ortak kullanılır; mesajda ev hizmeti sinyali (tesisat, temizlik…) ya da acil durum varsa
 * kapsam dışı sayılmaz.
 */

export type OutOfScopeDomain = "vehicle" | "software" | "homework" | "pet" | "event" | "health" | "legal" | "beauty" | "finance" | "travel" | "food" | "other";

const DOMAINS: Array<{ domain: OutOfScopeDomain; pattern: RegExp }> = [
  { domain: "vehicle", pattern: /(?:^|[^\p{L}\p{N}])(araba|arac|oto(?![\p{L}\p{N}])|otomobil|motosiklet|lastik|akü|aku(?![\p{L}\p{N}])|egzoz|kaporta|oto ?tamir|sanziman|şanzıman|motor yagi|motor yağı|triger|debriyaj)/u },
  { domain: "software", pattern: /(?:^|[^\p{L}\p{N}])(web ?site|website|yazilim|yazılım|uygulama yap|app yap|kod yaz|kodlama|wordpress|seo(?![\p{L}\p{N}])|logo tasar|instagram hesab|sosyal medya yonet|sosyal medya yönet|bilgisayar tamir|laptop tamir|telefon tamir|ekran degis|ekran değiş)/u },
  { domain: "homework", pattern: /(?:^|[^\p{L}\p{N}])(odev|ödev|ders ver|ozel ders|özel ders|ogretmen|öğretmen|sinav|sınav|tez yaz|makale yaz|ceviri|çeviri|tercume|tercüme|ingilizce ders|matematik)/u },
  { domain: "pet", pattern: /(?:^|[^\p{L}\p{N}])(kopek|köpek|kedi(?![\p{L}\p{N}])|kedim|kus(?![\p{L}\p{N}])|kuş(?![\p{L}\p{N}])|evcil|pet bakic|pet bakıc|veteriner|hayvan bakic|hayvan bakıc|gezdir)/u },
  { domain: "event", pattern: /(?:^|[^\p{L}\p{N}])(dugun|düğün|nisan(?![\p{L}\p{N}])|nişan|fotografci|fotoğrafçı|kameraman|dj(?![\p{L}\p{N}])|organizasyon|dogum gunu|doğum günü|parti organiz|catering|davetiye)/u },
  { domain: "health", pattern: /(?:^|[^\p{L}\p{N}])(doktor|hastane|ilac|ilaç|recete|reçete|dis agr|diş ağr|psikolog|terapi|fizyoterapi|hemsire|hemşire|hasta bakic|hasta bakıc|yasli bakim|yaşlı bakım|diyet)/u },
  { domain: "legal", pattern: /(?:^|[^\p{L}\p{N}])(avukat|dava(?![\p{L}\p{N}])|mahkeme|noter|hukuk|icra(?![\p{L}\p{N}])|bosanma|boşanma|sozlesme yaz|sözleşme yaz|vekalet)/u },
  { domain: "beauty", pattern: /(?:^|[^\p{L}\p{N}])(kuafor|kuaför|berber|makyaj|manikur|manikür|pedikur|pedikür|masaj|sac boya|saç boya|epilasyon|guzellik|güzellik)/u },
  { domain: "finance", pattern: /(?:^|[^\p{L}\p{N}])(kredi(?![\p{L}\p{N}])|borc(?![\p{L}\p{N}])|borç(?![\p{L}\p{N}])|muhasebe|vergi(?![\p{L}\p{N}])|sigorta polic|yatirim|yatırım|kripto|hisse(?![\p{L}\p{N}])|banka hesab)/u },
  { domain: "travel", pattern: /(?:^|[^\p{L}\p{N}])(ucak bilet|uçak bilet|otel rezerv|tatil(?![\p{L}\p{N}])|vize(?![\p{L}\p{N}])|pasaport|seyahat|transfer arac|transfer araç)/u },
  { domain: "food", pattern: /(?:^|[^\p{L}\p{N}])(yemek siparis|yemek sipariş|restoran|pizza|hamburger|kurye|market siparis|market sipariş|asci(?![\p{L}\p{N}])|aşçı|catering)/u },
];

function fold(text: string) {
  return text.toLocaleLowerCase("tr-TR").replace(/[ıİ]/g, c => (c === "ı" ? "i" : "i")).replace(/\s+/g, " ").trim();
}

/** Saf eşleme: mesajda kapsam dışı alan sinyali. Ev hizmeti/acil kontrolü çağıran yapar (bkz. detectOutOfScope). */
export function matchOutOfScopeDomain(message: string): OutOfScopeDomain | null {
  const text = fold(message);
  if (!text) return null;
  const hit = DOMAINS.find(item => item.pattern.test(text));
  return hit ? hit.domain : null;
}

const SCOPE_LIST: Record<FuwiLocale, string> = {
  tr: "temizlik, tesisat, elektrik, boya badana, klima ve beyaz eşya, mobilya montajı, nakliye yardımı, çilingir, halı yıkama, havuz ve bahçe bakımı",
  en: "cleaning, plumbing, electrical, painting, AC and appliance service, furniture assembly, moving help, locksmith, carpet cleaning, pool and garden care",
  ar: "التنظيف، السباكة، الكهرباء، الدهان، صيانة المكيفات والأجهزة، تركيب الأثاث، المساعدة في النقل، فتح الأقفال، غسيل السجاد، العناية بالحديقة والمسبح",
  ru: "уборка, сантехника, электрика, покраска, кондиционеры и бытовая техника, сборка мебели, помощь при переезде, вскрытие замков, чистка ковров, уход за садом и бассейном",
};

export function outOfScopeSummary(locale: FuwiLocale, domain: OutOfScopeDomain): string {
  const byLocale: Record<FuwiLocale, Record<"vehicle" | "software" | "homework" | "pet" | "event" | "health" | "legal" | "beauty" | "finance" | "travel" | "food" | "other", string>> = {
    tr: {
      vehicle: "Araç tamiri ve bakımı FUWU'nun kapsamında değil; bunun için bir oto servisine başvurmalısın.",
      software: "Yazılım, web sitesi ve cihaz tamiri FUWU'nun kapsamında değil.",
      homework: "Ödev, ders ve çeviri işleri FUWU'nun kapsamında değil.",
      pet: "Evcil hayvan bakımı ve gezdirme FUWU'nun kapsamında değil.",
      event: "Düğün, organizasyon ve fotoğraf çekimi FUWU'nun kapsamında değil.",
      health: "Sağlık ve bakım hizmetleri FUWU'nun kapsamında değil; acil bir durumsa 112'yi ara.",
      legal: "Hukuki işler FUWU'nun kapsamında değil.",
      beauty: "Güzellik ve kuaför hizmetleri FUWU'nun kapsamında değil.",
      finance: "Finans, muhasebe ve vergi konuları FUWU'nun kapsamında değil.",
      travel: "Seyahat ve bilet işleri FUWU'nun kapsamında değil.",
      food: "Yemek ve market siparişi FUWU'nun kapsamında değil.",
      other: "Bu istek FUWU'nun kapsamında değil.",
    },
    en: {
      vehicle: "Vehicle repair and maintenance is outside FUWU's scope.", software: "Software, websites and device repair are outside FUWU's scope.",
      homework: "Homework, tutoring and translation are outside FUWU's scope.", pet: "Pet care and dog walking are outside FUWU's scope.",
      event: "Weddings, events and photography are outside FUWU's scope.", health: "Health and care services are outside FUWU's scope; in an emergency call 112.",
      legal: "Legal matters are outside FUWU's scope.", beauty: "Beauty and hairdressing services are outside FUWU's scope.",
      finance: "Finance, accounting and tax are outside FUWU's scope.", travel: "Travel and tickets are outside FUWU's scope.",
      food: "Food and grocery delivery are outside FUWU's scope.", other: "This request is outside FUWU's scope.",
    },
    ar: {
      vehicle: "إصلاح السيارات خارج نطاق FUWU.", software: "البرمجيات والمواقع وإصلاح الأجهزة خارج نطاق FUWU.", homework: "الواجبات والدروس والترجمة خارج نطاق FUWU.",
      pet: "رعاية الحيوانات الأليفة خارج نطاق FUWU.", event: "الأعراس والفعاليات والتصوير خارج نطاق FUWU.", health: "الخدمات الصحية خارج نطاق FUWU؛ في الطوارئ اتصل بـ 112.",
      legal: "الأمور القانونية خارج نطاق FUWU.", beauty: "خدمات التجميل والحلاقة خارج نطاق FUWU.", finance: "المال والمحاسبة والضرائب خارج نطاق FUWU.",
      travel: "السفر والتذاكر خارج نطاق FUWU.", food: "توصيل الطعام والبقالة خارج نطاق FUWU.", other: "هذا الطلب خارج نطاق FUWU.",
    },
    ru: {
      vehicle: "Ремонт автомобилей вне сферы FUWU.", software: "Программы, сайты и ремонт техники вне сферы FUWU.", homework: "Домашние задания, уроки и переводы вне сферы FUWU.",
      pet: "Уход за животными вне сферы FUWU.", event: "Свадьбы, мероприятия и фотосъёмка вне сферы FUWU.", health: "Медицинские услуги вне сферы FUWU; в экстренном случае звоните 112.",
      legal: "Юридические вопросы вне сферы FUWU.", beauty: "Услуги красоты и парикмахеров вне сферы FUWU.", finance: "Финансы, бухгалтерия и налоги вне сферы FUWU.",
      travel: "Путешествия и билеты вне сферы FUWU.", food: "Доставка еды и продуктов вне сферы FUWU.", other: "Этот запрос вне сферы FUWU.",
    },
  };
  const tail: Record<FuwiLocale, string> = {
    tr: `Fuwi yalnızca evle ilgili işlerde yardımcı olur: ${SCOPE_LIST.tr}. Evinle ilgili bir ihtiyacın varsa yaz, hemen bakalım.`,
    en: `Fuwi only helps with home services: ${SCOPE_LIST.en}. If you need something for your home, tell me.`,
    ar: `يساعد Fuwi فقط في خدمات المنزل: ${SCOPE_LIST.ar}. إذا كنت بحاجة إلى شيء لمنزلك، أخبرني.`,
    ru: `Fuwi помогает только с домашними услугами: ${SCOPE_LIST.ru}. Если нужно что-то для дома, напишите.`,
  };
  return `${byLocale[locale][domain]} ${tail[locale]}`;
}
