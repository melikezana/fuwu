import type { FuwiLocale } from "@/lib/ai/locale";

/**
 * Kapsam dışı istek tespiti. Fuwi yalnızca evle ilgili hizmetlerde yardımcı olur; araba, yazılım, ödev,
 * evcil hayvan bakımı, düğün, sağlık, hukuk gibi isteklerde "biraz daha ayrıntı yaz" diye oyalamak ya da
 * usta aramak yerine net ve kibar bir kapsam cevabı verir. Kural tabanlı yedek, model çıktısı ve istek
 * girişinde ortak kullanılır; mesajda ev hizmeti sinyali (tesisat, temizlik…) ya da acil durum varsa
 * kapsam dışı sayılmaz.
 */

export type OutOfScopeDomain = "building" | "vehicle" | "software" | "homework" | "pet" | "event" | "health" | "legal" | "beauty" | "finance" | "travel" | "food" | "other";

const DOMAINS: Array<{ domain: OutOfScopeDomain; pattern: RegExp }> = [
  { domain: "building", pattern: /(?:^|[^\p{L}\p{N}])(asansor|asansör|apartman yonetim|apartman yönetim|site yonetim|site yönetim|aidat|kapici|kapıcı|bina yonetici|bina yönetici)/u },
  { domain: "vehicle", pattern: /(?:^|[^\p{L}\p{N}])(araba|arac|oto(?![\p{L}\p{N}])|otomobil|motosiklet|lastik|akü|aku(?![\p{L}\p{N}])|egzoz|kaporta|oto ?tamir|sanziman|şanzıman|motor yagi|motor yağı|triger|debriyaj)/u },
  { domain: "software", pattern: /(?:^|[^\p{L}\p{N}])(web ?site|website|yazilim|yazılım|uygulama yap|app yap|kod yaz|kodlama|python|javascript|typescript|react(?![\p{L}\p{N}])|component|programlama|wordpress|seo(?![\p{L}\p{N}])|logo tasar|instagram hesab|sosyal medya yonet|sosyal medya yönet|bilgisayar tamir|laptop tamir|telefon tamir|ekran degis|ekran değiş)/u },
  { domain: "homework", pattern: /(?:^|[^\p{L}\p{N}])(odev|ödev|ders ver|ozel ders|özel ders|ogretmen|öğretmen|sinav|sınav|tez yaz|makale yaz|kompozisyon|essay|turev|türev|integral|ceviri|çeviri|tercume|tercüme|ingilizce ders|matematik)/u },
  { domain: "pet", pattern: /(?:^|[^\p{L}\p{N}])(kopek|köpek|kedi(?![\p{L}\p{N}])|kedim|kus(?![\p{L}\p{N}])|kuş(?![\p{L}\p{N}])|evcil|pet bakic|pet bakıc|veteriner|hayvan bakic|hayvan bakıc|gezdir)/u },
  { domain: "event", pattern: /(?:^|[^\p{L}\p{N}])(dugun|düğün|nisan(?![\p{L}\p{N}])|nişan|fotografci|fotoğrafçı|kameraman|dj(?![\p{L}\p{N}])|organizasyon|dogum gunu|doğum günü|parti organiz|catering|davetiye)/u },
  { domain: "health", pattern: /(?:^|[^\p{L}\p{N}])(doktor|hastane|ilac|ilaç|recete|reçete|antibiyotik|agri kesici|ağrı kesici|bas agr|baş ağr|basim agr|başım ağr|bogaz|boğaz|atesim|ateşim|dis agr|diş ağr|psikolog|terapi|fizyoterapi|hemsire|hemşire|hasta bakic|hasta bakıc|yasli bakim|yaşlı bakım|diyet)/u },
  { domain: "legal", pattern: /(?:^|[^\p{L}\p{N}])(avukat|dava(?![\p{L}\p{N}])|mahkeme|noter|hukuk|icra(?![\p{L}\p{N}])|bosanma|boşanma|sozlesme yaz|sözleşme yaz|vekalet|trafik cezas|cezaya itiraz|cezasina itiraz|cezasına itiraz|itiraz dilekce|kiraci(mi|yi|yı) (nasil|nasıl) (cikar|çıkar)|kiracımı)/u },
  { domain: "beauty", pattern: /(?:^|[^\p{L}\p{N}])(kuafor|kuaför|berber|makyaj|manikur|manikür|pedikur|pedikür|masaj|sac boya|saç boya|epilasyon|guzellik|güzellik)/u },
  { domain: "finance", pattern: /(?:^|[^\p{L}\p{N}])(kredi(?![\p{L}\p{N}])|borc(?![\p{L}\p{N}])|borç(?![\p{L}\p{N}])|muhasebe|vergi(?![\p{L}\p{N}])|sigorta polic|yatirim|yatırım|kripto|hisse(?![\p{L}\p{N}])|banka hesab)/u },
  { domain: "other", pattern: /(?:^|[^\p{L}\p{N}])(oy ver|kime oy|secim(?![\p{L}\p{N}])|seçim(?![\p{L}\p{N}])|hangi parti|siyaset|cumhurbaskan|cumhurbaşkan|milletvekil)/u },
  { domain: "travel", pattern: /(?:^|[^\p{L}\p{N}])(ucak bilet|uçak bilet|otel rezerv|tatil(?![\p{L}\p{N}])|vize(?![\p{L}\p{N}])|pasaport|seyahat|transfer arac|transfer araç)/u },
  { domain: "food", pattern: /(?:^|[^\p{L}\p{N}])(yemek siparis|yemek sipariş|restoran|pizza|hamburger|kurye|market siparis|market sipariş|asci(?![\p{L}\p{N}])|aşçı|catering|tarif ver|tarifi|pisireyim|pişireyim|ne pisir|ne pişir|yemek yap)/u },
];

function fold(text: string) {
  return text.toLocaleLowerCase("tr-TR").replace(/[ıİ]/g, c => (c === "ı" ? "i" : "i")).replace(/\s+/g, " ").trim();
}

// Ev hizmeti anahtar kelimesiyle çakışsa bile kapsam dışı olduğu kesin olan ifadeler ("saç boyası" ≠ boya badana,
// "araba" ≠ ev). Kategori tespitinden ÖNCE uygulanır; acil durum yine her şeyi ezer.
const STRONG: Array<{ domain: OutOfScopeDomain; pattern: RegExp }> = [
  { domain: "beauty", pattern: /(sac|saç) (boya|kes|rengi)|kuafor|kuaför|berber|makyaj|epilasyon/u },
  { domain: "vehicle", pattern: /(?:^|[^\p{L}\p{N}])(araba|arac(?![\p{L}\p{N}])|aracim|aracın|otomobil|motosiklet|lastik|akü|aku(?![\p{L}\p{N}])|akusu|aküsü|mars basm|marş basm)/u },
  { domain: "health", pattern: /(?:^|[^\p{L}\p{N}])(antibiyotik|ilac al|ilaç al|doktora|hastane|recete|reçete|bogaz|boğaz|atesim|ateşim|basim agr|başım ağr)/u },
  { domain: "food", pattern: /(tarif ver|pisireyim|pişireyim|ne pisir|ne pişir|yemek siparis|yemek sipariş|pizza)/u },
  { domain: "homework", pattern: /(?:^|[^\p{L}\p{N}])(odev|ödev|kompozisyon|turev|türev|integral|tez yaz|makale yaz)/u },
  { domain: "software", pattern: /(?:^|[^\p{L}\p{N}])(python|javascript|typescript|react component|kod yaz|kodu duzelt|kodu düzelt|wifi|wi-fi|internet (cekmiyor|çekmiyor|yok|yavas|yavaş|kesil)|modem|bilgisayar|laptop|telefonum|telefon ekran|yazici|yazıcı|printer)/u },
  { domain: "building", pattern: /(?:^|[^\p{L}\p{N}])(asansor|asansör|aidat|apartman yonetim|apartman yönetim)/u },
  { domain: "other", pattern: /(oy ver|kime oy|hangi parti|siyaset|cumhurbaskan|cumhurbaşkan)/u },
  { domain: "legal", pattern: /(trafik cezas|cezasina itiraz|cezasına itiraz|kiracimi (nasil|nasıl)|kiracımı|dava ac|dava aç|bosanma|boşanma)/u },
];

/** Kategori anahtar kelimesiyle çakışsa da kapsam dışı sayılması gereken alan; yoksa null. */
export function matchStrongOutOfScope(message: string): OutOfScopeDomain | null {
  const text = fold(message);
  if (!text) return null;
  const hit = STRONG.find(item => item.pattern.test(text));
  return hit ? hit.domain : null;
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
  const byLocale: Record<FuwiLocale, Record<"building" | "vehicle" | "software" | "homework" | "pet" | "event" | "health" | "legal" | "beauty" | "finance" | "travel" | "food" | "other", string>> = {
    tr: {
      vehicle: "Araç tamiri ve bakımı FUWU'nun kapsamında değil; bunun için bir oto servisine başvurmalısın.",
      software: "Yazılım, internet, bilgisayar ve telefon tamiri FUWU'nun kapsamında değil; internet için servis sağlayıcını ara.",
      building: "Asansör, aidat ve apartman ortak alanları bina yönetiminin sorumluluğunda; FUWU yalnızca dairenin içindeki işlere bakar.",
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
      vehicle: "Vehicle repair and maintenance is outside FUWU's scope.", software: "Software, internet, computers and phone repair are outside FUWU's scope.", building: "Elevators, building fees and common areas are the building management's responsibility; FUWU covers work inside your home.",
      homework: "Homework, tutoring and translation are outside FUWU's scope.", pet: "Pet care and dog walking are outside FUWU's scope.",
      event: "Weddings, events and photography are outside FUWU's scope.", health: "Health and care services are outside FUWU's scope; in an emergency call 112.",
      legal: "Legal matters are outside FUWU's scope.", beauty: "Beauty and hairdressing services are outside FUWU's scope.",
      finance: "Finance, accounting and tax are outside FUWU's scope.", travel: "Travel and tickets are outside FUWU's scope.",
      food: "Food and grocery delivery are outside FUWU's scope.", other: "This request is outside FUWU's scope.",
    },
    ar: {
      building: "المصاعد والمناطق المشتركة من مسؤولية إدارة المبنى؛ FUWU يغطي الأعمال داخل المنزل.", vehicle: "إصلاح السيارات خارج نطاق FUWU.", software: "البرمجيات والمواقع وإصلاح الأجهزة خارج نطاق FUWU.", homework: "الواجبات والدروس والترجمة خارج نطاق FUWU.",
      pet: "رعاية الحيوانات الأليفة خارج نطاق FUWU.", event: "الأعراس والفعاليات والتصوير خارج نطاق FUWU.", health: "الخدمات الصحية خارج نطاق FUWU؛ في الطوارئ اتصل بـ 112.",
      legal: "الأمور القانونية خارج نطاق FUWU.", beauty: "خدمات التجميل والحلاقة خارج نطاق FUWU.", finance: "المال والمحاسبة والضرائب خارج نطاق FUWU.",
      travel: "السفر والتذاكر خارج نطاق FUWU.", food: "توصيل الطعام والبقالة خارج نطاق FUWU.", other: "هذا الطلب خارج نطاق FUWU.",
    },
    ru: {
      building: "Лифты и общие зоны — ответственность управления домом; FUWU занимается работами внутри квартиры.", vehicle: "Ремонт автомобилей вне сферы FUWU.", software: "Программы, сайты и ремонт техники вне сферы FUWU.", homework: "Домашние задания, уроки и переводы вне сферы FUWU.",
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
