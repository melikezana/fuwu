import { create } from "zustand";
import type { TextStyle } from "react-native";
import { readPref, writePref } from "./prefs";

// Fuwi dili: Türkçe (varsayılan), English, العربية (sağdan sola), Русский.
// Ses tanıma, yapay zekâ yanıtı ve ana ekran metinleri aynı dilde. Seçim cihazda saklanır.
// Varsayılan her zaman Türkçe (telefonu İngilizce olan Türk kullanıcı da Türkçe başlar); diğer diller seçilince açılır.

export type FuwiLang = "tr" | "en" | "ar" | "ru";

export const LANGS: { code: FuwiLang; label: string; name: string; speech: string; intl: string }[] = [
  { code: "tr", label: "TR", name: "Türkçe", speech: "tr-TR", intl: "tr-TR" },
  { code: "en", label: "EN", name: "English", speech: "en-US", intl: "en-GB" },
  { code: "ar", label: "AR", name: "العربية", speech: "ar-SA", intl: "ar-u-nu-latn" },
  { code: "ru", label: "RU", name: "Русский", speech: "ru-RU", intl: "ru-RU" },
];

const isLang = (value: unknown): value is FuwiLang => value === "tr" || value === "en" || value === "ar" || value === "ru";


const stored = readPref<string>("lang", "");

export const useLang = create<{ lang: FuwiLang; setLang: (lang: FuwiLang) => void }>((set) => ({
  lang: isLang(stored) ? stored : "tr",
  setLang: (lang) => { writePref("lang", lang); set({ lang }); },
}));

export const speechCode = (lang: FuwiLang) => LANGS.find((l) => l.code === lang)?.speech ?? "tr-TR";
export const intlCode = (lang: FuwiLang) => LANGS.find((l) => l.code === lang)?.intl ?? "tr-TR";

/** Arapça metin sağdan sola yazılır ve sağa yaslanır (uygulamanın geri kalanı soldan sağa kalır). */
export const rtl = (lang: FuwiLang): TextStyle | undefined => (lang === "ar" ? { writingDirection: "rtl", textAlign: "right" } : undefined);

const tr = {
  title: "Ne lazım?", hint: "Dokun ve söyle", listening: "Dinliyorum…", transcribing: "Yazıya çevriliyor…", noVoice: "Derdini yaz, gerisini Fuwi halletsin.",
  placeholderIdle: "ya da yaz…", placeholderChat: "Bir şey ekle…", micStart: "Konuşarak anlat", micStop: "Dinlemeyi durdur", send: "Gönder", restart: "Baştan başla",
  district: "İlçe", pickDistrictA11y: "Hizmet ilçeni seç", orders: "Siparişlerim", language: "Dil",
  quick: [{ label: "Tesisat", message: "Tesisatta sorun var, usta lazım" }, { label: "Temizlik", message: "Ev temizliği istiyorum" }],
  ustaChip: "Usta ol", ustaMessage: "Usta olmak istiyorum",
  askDistrict: "Hangi ilçedesin? Sana en yakın ustayı bulayım.", pickDistrict: "İlçeni seç", searching: "Fuwi en iyisini arıyor…",
  ustaTitle: "Harika! Başvurunu 3 adımda bitiriyoruz.",
  ustaSteps: ["Bilgilerin: meslek, ilçe, ad, telefon (SMS kodu)", "Belgeler: kimlik, ustalık/MYK belgesi, adli sicil. Hepsini tek seferde at, ben türlerine ayırırım.", "Face ID: işe her başlarken yüzünle onaylarsın; yüz verin telefonundan çıkmaz."],
  ustaStart: "Başvuruya başla", call112: "112'yi ara", priceFrom: (price: string) => `${price}'den`,
  suggested: (name: string, when: string, price: string) => `Önerilen usta ${name}, ${when}, ${price}`, openProfile: (name: string) => `${name} profilini aç`,
  profileHint: "Ustanın doğrulamalarını, hizmetlerini ve yorumlarını gösterir", changeTime: "Saati değiştir", change: "Değiştir", payNote: "Ödeme iş bitince ustaya geçer",
  confirm: "Onayla", more: (n: number) => `${n} seçenek daha`, bestReady: "En iyisi hazır.", services: "Uygun hizmetler",
  noSlot: (district: string) => `${district} için şu an boş saat bulamadım; hizmeti açıp başka gün seçebilirsin.`, thisDistrict: "Bu ilçe",
  followUp: "Biraz daha anlatır mısın? Ne oldu, nerede?", emergency: "Bu acil olabilir. Önce güvenliğini sağla ve 112'yi ara.", today: "Bugün", tomorrow: "Yarın",
  loc: {
    ask: "Neredesin? Konumunu kullanayım, sana en yakın ustayı bulayım.", use: "Konumumu kullan", locating: "Konumun bulunuyor…", orPick: "ya da ilçeni seç",
    change: "Konumu değiştir", privacy: "Konumun yalnızca sana en yakın ustayı bulmak için kullanılır ve bu telefonda saklanır.",
    errors: { denied: "Konum izni verilmedi. Ayarlar > FUWU > Konum'dan izin verebilir ya da ilçeni seçebilirsin.", unavailable: "Konum alınamadı. Konum servisini açıp tekrar dene ya da ilçeni seç.", outside: "Şimdilik yalnızca İstanbul'da hizmet veriyoruz. İstanbul'daki ilçeni seçebilirsin." },
    unit: { km: "km", m: "m", min: "dk" }, addToAddress: "Adrese ekle", addDetails: "Bina, kat ve daire numarasını eklemeyi unutma.", elsewhere: (place: string, chosen: string) => `Konumun ${place} görünüyor; bu sipariş ${chosen} için.`,
  },
  voice: {
    mute: "Sesli yanıtı kapat", unmute: "Sesli yanıtı aç", confirmHint: "Onaylamak için “onayla”, başka saat için “değiştir” de.",
    locationHint: "Konumunu kullanmam için “evet” de ya da ilçeni söyle.", currency: "lira", windowMissed: "İstediğin saatte boş usta yok; en yakın saat bu.",
    opening: "Ödeme adımını açıyorum.", stopped: "Tamam, buradayım.", interrupt: "Sözünü kes ve konuş",
  },
  tabs: { index: "Ana Sayfa", kesfet: "Keşfet", fuwi: "Fuwi AI", siparisler: "Siparişler", hesabim: "Hesabım", assistant: "Fuwi asistanı" },
  chat: {
    sub: "Yapay zekâ asistanı · fotoğrafla da sorabilirsin", disclaimer: "Fuwi bir yapay zekâ asistanıdır. Acil durumda 112'yi, gaz kokusunda 187'yi ara.", greeting: "Merhaba! Sorunu yaz ya da fotoğrafını çek, doğru hizmeti bulayım.",
    suggestions: ["Lavabo altından su damlıyor", "Priz kıvılcım çıkarıyor", "Klima soğutmuyor", "Usta olmak istiyorum"], photoQuestion: "Fotoğraftaki sorun ne olabilir?", meanwhile: "Şimdilik:",
    found: "Sana uygun hizmetler bunlar:", proReply: "Başvuru 3 adım: bilgilerin, belgelerin, Face ID. Başlayalım.", ordersReply: "Siparişinin durumunu, ustanın konumunu ve kapı kodunu Siparişlerim'de görürsün.",
    selectService: (name: string) => `${name} hizmetini seç`, fromPrice: (price: string) => `${price}'den başlayan`, soon: "Usta takvimi açılıyor", select: "Seç", thinking: "Fuwi düşünüyor…",
    listening: "Dinliyorum… konuşman bitince kendiliğinden gönderirim.", removePhoto: "Fotoğrafı kaldır", remove: "Kaldır", takePhoto: "Fotoğraf çek", sentPhoto: "Gönderdiğin fotoğraf",
    write: "Fuwi'ye yaz", placeholder: "Yaz ya da konuş…", startApplication: "Başvuruya başla", openOrders: "Siparişlerimi aç",
  },
  demo: "Demo · örnek fiyatlar, gerçek sipariş alınmaz",
  loadFailed: "Hizmetler yüklenemedi", loadFailedText: "Bağlantını kontrol edip tekrar dene.", retry: "Tekrar dene",
  reasons: {} as Record<string, string>,
};

export type HomeText = typeof tr;

const en: HomeText = {
  title: "What do you need?", hint: "Tap and speak", listening: "Listening…", transcribing: "Transcribing…", noVoice: "Type your problem and let Fuwi handle the rest.",
  placeholderIdle: "or type…", placeholderChat: "Add something…", micStart: "Speak your request", micStop: "Stop listening", send: "Send", restart: "Start over",
  district: "District", pickDistrictA11y: "Choose your district", orders: "My orders", language: "Language",
  quick: [{ label: "Plumbing", message: "I have a plumbing problem and need a pro" }, { label: "Cleaning", message: "I need home cleaning" }],
  ustaChip: "Become a pro", ustaMessage: "I want to become a pro",
  askDistrict: "Which district are you in? I'll find the nearest pro.", pickDistrict: "Choose your district", searching: "Fuwi is finding the best match…",
  ustaTitle: "Great! Your application takes 3 steps.",
  ustaSteps: ["Your details: trade, district, name, phone (SMS code)", "Documents: ID, qualification certificate, criminal record. Send them all at once; I'll sort them by type.", "Face ID: confirm with your face each time you start a job; your face data never leaves your phone."],
  ustaStart: "Start application", call112: "Call 112", priceFrom: (price: string) => `from ${price}`,
  suggested: (name: string, when: string, price: string) => `Suggested pro ${name}, ${when}, ${price}`, openProfile: (name: string) => `Open ${name}'s profile`,
  profileHint: "Shows the pro's verifications, services and reviews", changeTime: "Change time", change: "Change", payNote: "Payment goes to the pro after the job",
  confirm: "Confirm", more: (n: number) => (n === 1 ? "1 more option" : `${n} more options`), bestReady: "Best match ready.", services: "Matching services",
  noSlot: (district: string) => `No free time in ${district} right now; open the service to pick another day.`, thisDistrict: "This district",
  followUp: "Could you tell me a bit more? What happened, and where?", emergency: "This may be an emergency. Get to safety first and call 112.", today: "Today", tomorrow: "Tomorrow",
  loc: {
    ask: "Where are you? Let me use your location to find the nearest pro.", use: "Use my location", locating: "Finding your location…", orPick: "or choose your district",
    change: "Change location", privacy: "Your location is only used to find the nearest pro and is stored on this phone.",
    errors: { denied: "Location permission wasn't granted. Allow it in Settings > FUWU > Location or choose your district.", unavailable: "Couldn't get your location. Turn on location services and try again, or choose your district.", outside: "For now we only serve Istanbul. You can choose a district in Istanbul." },
    unit: { km: "km", m: "m", min: "min" }, addToAddress: "Add to address", addDetails: "Don't forget the building, floor and flat number.", elsewhere: (place: string, chosen: string) => `You seem to be in ${place}; this order is for ${chosen}.`,
  },
  voice: {
    mute: "Turn voice replies off", unmute: "Turn voice replies on", confirmHint: "Say “confirm” to book, or “change” for another time.",
    locationHint: "Say “yes” to use your location, or tell me your district.", currency: "lira", windowMissed: "No pro is free at the time you asked; this is the nearest time.",
    opening: "Opening the payment step.", stopped: "Okay, I'm here.", interrupt: "Interrupt and speak",
  },
  tabs: { index: "Home", kesfet: "Explore", fuwi: "Fuwi AI", siparisler: "Orders", hesabim: "Account", assistant: "Fuwi assistant" },
  chat: {
    sub: "AI assistant · you can also ask with a photo", disclaimer: "Fuwi is an AI assistant. In an emergency call 112; if you smell gas call 187.", greeting: "Hi! Describe the problem or take a photo and I'll find the right service.",
    suggestions: ["Water is dripping under the sink", "A socket is sparking", "The air conditioner isn't cooling", "I want to become a pro"], photoQuestion: "What could the problem in this photo be?", meanwhile: "For now:",
    found: "These services fit your request:", proReply: "Applying takes 3 steps: your details, documents, Face ID. Let's start.", ordersReply: "You can see your order status, your pro's location and the door code in My Orders.",
    selectService: (name: string) => `Choose ${name}`, fromPrice: (price: string) => `from ${price}`, soon: "Pro calendar opening soon", select: "Choose", thinking: "Fuwi is thinking…",
    listening: "Listening… I'll send it when you stop talking.", removePhoto: "Remove photo", remove: "Remove", takePhoto: "Take a photo", sentPhoto: "Your photo",
    write: "Message Fuwi", placeholder: "Type or speak…", startApplication: "Start application", openOrders: "Open my orders",
  },
  demo: "Demo · sample prices, no real orders",
  loadFailed: "Couldn't load services", loadFailedText: "Check your connection and try again.", retry: "Try again",
  reasons: { "En erken müsait": "Earliest available", "En yüksek puan": "Top rated", "En uygun fiyat": "Best price" },
};

const ar: HomeText = {
  title: "ماذا تحتاج؟", hint: "اضغط وتحدّث", listening: "أستمع…", transcribing: "جارٍ التحويل إلى نص…", noVoice: "اكتب مشكلتك ودع فوي يتولى الباقي.",
  placeholderIdle: "أو اكتب…", placeholderChat: "أضف شيئًا…", micStart: "تحدّث بطلبك", micStop: "إيقاف الاستماع", send: "إرسال", restart: "البدء من جديد",
  district: "المنطقة", pickDistrictA11y: "اختر منطقتك", orders: "طلباتي", language: "اللغة",
  quick: [{ label: "سباكة", message: "عندي مشكلة في السباكة وأحتاج فنيًا" }, { label: "تنظيف", message: "أحتاج تنظيف المنزل" }],
  ustaChip: "انضم كفني", ustaMessage: "أريد أن أصبح فنيًا",
  askDistrict: "في أي منطقة أنت؟ سأجد لك أقرب فني.", pickDistrict: "اختر منطقتك", searching: "فوي يبحث عن الأفضل…",
  ustaTitle: "رائع! طلبك يتم في 3 خطوات.",
  ustaSteps: ["بياناتك: المهنة، المنطقة، الاسم، الهاتف (رمز SMS)", "الوثائق: الهوية، شهادة الكفاءة، السجل العدلي. أرسلها كلها دفعة واحدة وسأرتبها حسب النوع.", "بصمة الوجه: تؤكد بوجهك عند بدء كل عمل؛ بيانات وجهك لا تغادر هاتفك."],
  ustaStart: "ابدأ الطلب", call112: "اتصل بـ 112", priceFrom: (price: string) => `ابتداءً من ${price}`,
  suggested: (name: string, when: string, price: string) => `الفني المقترح ${name}، ${when}، ${price}`, openProfile: (name: string) => `افتح ملف ${name}`,
  profileHint: "يعرض توثيقات الفني وخدماته وتقييماته", changeTime: "تغيير الوقت", change: "تغيير", payNote: "يُحوَّل الدفع للفني بعد إنجاز العمل",
  confirm: "تأكيد", more: (n: number) => `${n} خيارات أخرى`, bestReady: "أفضل خيار جاهز.", services: "خدمات مناسبة",
  noSlot: (district: string) => `لا يوجد وقت متاح في ${district} الآن؛ افتح الخدمة لاختيار يوم آخر.`, thisDistrict: "هذه المنطقة",
  followUp: "هل يمكنك أن تخبرني بالمزيد؟ ماذا حدث وأين؟", emergency: "قد تكون هذه حالة طارئة. ابتعد عن الخطر أولًا واتصل بـ 112.", today: "اليوم", tomorrow: "غدًا",
  loc: {
    ask: "أين أنت؟ دعني أستخدم موقعك لأجد لك أقرب فني.", use: "استخدم موقعي", locating: "جارٍ تحديد موقعك…", orPick: "أو اختر منطقتك",
    change: "تغيير الموقع", privacy: "يُستخدم موقعك فقط للعثور على أقرب فني ويُحفظ على هذا الهاتف.",
    errors: { denied: "لم يُمنح إذن الموقع. اسمح به من الإعدادات > FUWU > الموقع أو اختر منطقتك.", unavailable: "تعذّر تحديد موقعك. فعّل خدمات الموقع وحاول مجددًا أو اختر منطقتك.", outside: "نخدم حاليًا إسطنبول فقط. يمكنك اختيار منطقة في إسطنبول." },
    unit: { km: "كم", m: "م", min: "د" }, addToAddress: "أضف إلى العنوان", addDetails: "لا تنسَ رقم المبنى والطابق والشقة.", elsewhere: (place: string, chosen: string) => `يبدو أنك في ${place}؛ هذا الطلب لـ ${chosen}.`,
  },
  voice: {
    mute: "إيقاف الرد الصوتي", unmute: "تشغيل الرد الصوتي", confirmHint: "قل «تأكيد» للحجز أو «تغيير» لوقت آخر.",
    locationHint: "قل «نعم» لأستخدم موقعك أو أخبرني بمنطقتك.", currency: "ليرة", windowMissed: "لا يوجد فني متاح في الوقت الذي طلبته؛ هذا أقرب وقت.",
    opening: "أفتح خطوة الدفع.", stopped: "حسنًا، أنا هنا.", interrupt: "قاطِع وتحدّث",
  },
  tabs: { index: "الرئيسية", kesfet: "استكشف", fuwi: "Fuwi AI", siparisler: "الطلبات", hesabim: "حسابي", assistant: "مساعد فوي" },
  chat: {
    sub: "مساعد ذكاء اصطناعي · يمكنك السؤال بصورة أيضًا", disclaimer: "فوي مساعد ذكاء اصطناعي. في الطوارئ اتصل بـ 112، وعند رائحة الغاز اتصل بـ 187.", greeting: "مرحبًا! اكتب مشكلتك أو التقط صورة لها وسأجد الخدمة المناسبة.",
    suggestions: ["الماء يتسرب تحت المغسلة", "المقبس يُصدر شرارًا", "المكيف لا يبرّد", "أريد أن أصبح فنيًا"], photoQuestion: "ما المشكلة التي قد تظهر في هذه الصورة؟", meanwhile: "الآن:",
    found: "هذه الخدمات تناسب طلبك:", proReply: "رائع! طلبك يتم في خطوات قليلة: بياناتك ووثائقك وبصمة الوجه.", ordersReply: "يمكنك رؤية حالة طلبك وموقع الفني ورمز الباب في طلباتي.",
    selectService: (name: string) => `اختر ${name}`, fromPrice: (price: string) => `ابتداءً من ${price}`, soon: "تقويم الفنيين يُفتح قريبًا", select: "اختر", thinking: "فوي يفكّر…",
    listening: "أستمع… سأرسل تلقائيًا عندما تتوقف.", removePhoto: "إزالة الصورة", remove: "إزالة", takePhoto: "التقط صورة", sentPhoto: "صورتك",
    write: "اكتب لفوي", placeholder: "اكتب أو تحدّث…", startApplication: "ابدأ الطلب", openOrders: "افتح طلباتي",
  },
  demo: "تجريبي · أسعار نموذجية، لا تُقبل طلبات حقيقية",
  loadFailed: "تعذّر تحميل الخدمات", loadFailedText: "تحقّق من اتصالك وحاول مجددًا.", retry: "حاول مجددًا",
  reasons: { "En erken müsait": "الأقرب موعدًا", "En yüksek puan": "الأعلى تقييمًا", "En uygun fiyat": "أفضل سعر" },
};

const ru: HomeText = {
  title: "Что вам нужно?", hint: "Нажмите и говорите", listening: "Слушаю…", transcribing: "Распознаю…", noVoice: "Опишите проблему, остальное сделает Fuwi.",
  placeholderIdle: "или напишите…", placeholderChat: "Добавить…", micStart: "Сказать голосом", micStop: "Остановить", send: "Отправить", restart: "Начать заново",
  district: "Район", pickDistrictA11y: "Выберите район", orders: "Мои заказы", language: "Язык",
  quick: [{ label: "Сантехника", message: "Проблема с сантехникой, нужен мастер" }, { label: "Уборка", message: "Нужна уборка дома" }],
  ustaChip: "Стать мастером", ustaMessage: "Хочу стать мастером",
  askDistrict: "В каком вы районе? Найду ближайшего мастера.", pickDistrict: "Выбрать район", searching: "Fuwi ищет лучший вариант…",
  ustaTitle: "Отлично! Заявка — 3 шага.",
  ustaSteps: ["Данные: профессия, район, имя, телефон (код SMS)", "Документы: удостоверение, квалификация, справка о несудимости. Отправьте всё сразу — я разложу по типам.", "Face ID: подтверждаете лицом начало каждой работы; данные лица не покидают телефон."],
  ustaStart: "Начать заявку", call112: "Позвонить 112", priceFrom: (price: string) => `от ${price}`,
  suggested: (name: string, when: string, price: string) => `Рекомендуемый мастер ${name}, ${when}, ${price}`, openProfile: (name: string) => `Открыть профиль: ${name}`,
  profileHint: "Показывает проверки, услуги и отзывы мастера", changeTime: "Изменить время", change: "Изменить", payNote: "Оплата переходит мастеру после работы",
  confirm: "Подтвердить", more: (n: number) => `Ещё вариантов: ${n}`, bestReady: "Лучший вариант готов.", services: "Подходящие услуги",
  noSlot: (district: string) => `В районе ${district} сейчас нет свободного времени; откройте услугу и выберите другой день.`, thisDistrict: "Этот район",
  followUp: "Расскажете чуть подробнее? Что случилось и где?", emergency: "Возможно, это экстренная ситуация. Сначала обеспечьте безопасность и позвоните 112.", today: "Сегодня", tomorrow: "Завтра",
  loc: {
    ask: "Где вы? Определю местоположение и найду ближайшего мастера.", use: "Определить местоположение", locating: "Определяю местоположение…", orPick: "или выберите район",
    change: "Изменить местоположение", privacy: "Местоположение используется только для поиска ближайшего мастера и хранится на этом телефоне.",
    errors: { denied: "Доступ к геолокации не предоставлен. Разрешите в Настройки > FUWU > Геопозиция или выберите район.", unavailable: "Не удалось определить местоположение. Включите геолокацию и повторите или выберите район.", outside: "Пока мы работаем только в Стамбуле. Выберите район Стамбула." },
    unit: { km: "км", m: "м", min: "мин" }, addToAddress: "Добавить в адрес", addDetails: "Не забудьте номер дома, этаж и квартиру.", elsewhere: (place: string, chosen: string) => `Похоже, вы в районе ${place}; этот заказ для ${chosen}.`,
  },
  voice: {
    mute: "Выключить голосовые ответы", unmute: "Включить голосовые ответы", confirmHint: "Скажите «подтвердить» для записи или «изменить» для другого времени.",
    locationHint: "Скажите «да», чтобы использовать местоположение, или назовите район.", currency: "лир", windowMissed: "В нужное время свободных мастеров нет; это ближайшее время.",
    opening: "Открываю оплату.", stopped: "Хорошо, я здесь.", interrupt: "Перебить и сказать",
  },
  tabs: { index: "Главная", kesfet: "Поиск", fuwi: "Fuwi AI", siparisler: "Заказы", hesabim: "Профиль", assistant: "Ассистент Fuwi" },
  chat: {
    sub: "ИИ-ассистент · можно спросить и по фото", disclaimer: "Fuwi — ИИ-ассистент. В экстренной ситуации звоните 112, при запахе газа — 187.", greeting: "Здравствуйте! Опишите проблему или сфотографируйте её — я найду нужную услугу.",
    suggestions: ["Под раковиной капает вода", "Розетка искрит", "Кондиционер не охлаждает", "Хочу стать мастером"], photoQuestion: "В чём может быть проблема на этом фото?", meanwhile: "Пока что:",
    found: "Вам подходят эти услуги:", proReply: "Отлично! Заявка — несколько шагов: данные, документы и Face ID.", ordersReply: "Статус заказа, местоположение мастера и код двери — в разделе «Мои заказы».",
    selectService: (name: string) => `Выбрать: ${name}`, fromPrice: (price: string) => `от ${price}`, soon: "Календарь мастеров скоро откроется", select: "Выбрать", thinking: "Fuwi думает…",
    listening: "Слушаю… отправлю, когда вы закончите.", removePhoto: "Удалить фото", remove: "Удалить", takePhoto: "Сделать фото", sentPhoto: "Ваше фото",
    write: "Написать Fuwi", placeholder: "Напишите или скажите…", startApplication: "Начать заявку", openOrders: "Мои заказы",
  },
  demo: "Демо · примерные цены, реальные заказы не принимаются",
  loadFailed: "Не удалось загрузить услуги", loadFailedText: "Проверьте соединение и повторите.", retry: "Повторить",
  reasons: { "En erken müsait": "Раньше всех", "En yüksek puan": "Лучший рейтинг", "En uygun fiyat": "Лучшая цена" },
};

export const HOME_TEXT: Record<FuwiLang, HomeText> = { tr, en, ar, ru };

export const reasonText = (lang: FuwiLang, reason: string) => HOME_TEXT[lang].reasons[reason] ?? reason;
export const rating = (lang: FuwiLang, value: number) => value.toLocaleString(intlCode(lang), { maximumFractionDigits: 1 });

// Usta adayı ve acil durum cümleleri başka dillerde de cihazda yakalanır (demo modu, bağlantı sorunu).
const proIntl = [/\b(become|join|register|work) (as )?(a )?(pro|provider|handyman|technician|tradesperson|plumber|electrician|cleaner)\b/, /(أريد|اريد|أود|اود) (أن |ان )?(أصبح|اصبح|أعمل|اعمل|أنضم|انضم|أسجل|اسجل)/, /(хочу|хотел[аи]?|могу) (стать|работать|зарегистрироваться|присоединиться)/];
const emergencyIntl = /smell(s)? (of )?gas|gas (smell|leak)|on fire|caught fire|smoke|sparking|electric shock|carbon monoxide|запах газа|пахнет газом|утечка газа|пожар|дым|искрит|ударило током|رائحة (ال)?غاز|ريحة (ال)?غاز|تسر(ي)?ب (ال)?غاز|حريق|دخان|شرار|صعق/;

export const proIntentIntl = (text: string) => proIntl.some((r) => r.test(text.toLowerCase()));
export const emergencyIntentIntl = (text: string) => emergencyIntl.test(text.toLowerCase());

// Demo modunda katalog araması Türkçedir: başka dildeki yaygın iş adlarına Türkçe karşılığı eklenir.
const HINTS: [RegExp, string][] = [
  [/plumb|leak|pipe|faucet|sink|drain|toilet|сантех|теч|кран|труб|унитаз|засор|سباك|تسر|حنفية|مغسلة|انسداد|مرحاض/, "tesisat su kaçağı musluk"],
  [/clean|уборк|чистк|تنظيف|نظافة/, "temizlik ev temizliği"],
  [/electric|socket|outlet|fuse|wiring|электри|розетк|проводк|كهرب|مقبس|اسلاك/, "elektrik priz"],
  [/paint|покрас|краск|دهان|طلاء/, "boya badana"],
  [/air ?con|кондиционер|مكيف|تكييف/, "klima"],
  [/washing machine|dishwasher|fridge|стиральн|посудомо|холодильник|غسالة|جلاية|ثلاجة/, "beyaz eşya"],
  [/lock|key|замок|ключ|قفل|مفتاح/, "çilingir kapı açma"],
  [/furniture|assembl|ikea|мебел|сборк|اثاث|تركيب/, "mobilya montajı"],
  [/mov(e|ing)|relocat|переезд|грузчик|نقل|عفش/, "nakliye taşıma"],
];

export const turkishHint = (text: string) => {
  const lower = text.toLowerCase();
  const words = HINTS.filter(([pattern]) => pattern.test(lower)).map(([, hint]) => hint);
  return words.length ? `${text} ${words.join(" ")}` : text;
};

// Sesli komutlar (kısa cevaplar, her dilde): onayla, değiştir, diğer seçenekler, hayır/dur, konumumu kullan.
const COMMANDS = {
  confirm: ["onayla", "onaylıyorum", "onayliyorum", "evet", "tamam", "olur", "kabul", "confirm", "yes", "ok", "okay", "book", "book it", "نعم", "أكد", "اكد", "تأكيد", "موافق", "да", "подтвердить", "подтверждаю", "хорошо", "ок"],
  change: ["değiştir", "degistir", "başka saat", "baska saat", "saati değiştir", "change", "another time", "different time", "غير", "تغيير", "وقت آخر", "изменить", "другое время"],
  more: ["diğer", "diger", "diğerleri", "başka usta", "baska usta", "seçenek", "seçenekler", "other", "others", "more", "options", "أخرى", "اخرى", "خيارات", "другие", "ещё", "еще", "варианты"],
  stop: ["hayır", "hayir", "vazgeç", "vazgec", "iptal", "dur", "no", "cancel", "stop", "لا", "إلغاء", "توقف", "нет", "отмена", "стоп"],
  locate: ["konumumu kullan", "konum", "konumum", "use my location", "location", "موقعي", "الموقع", "местоположение", "геолокация"],
} as const;
export type VoiceCommand = keyof typeof COMMANDS;

/** Kısa cevabı (en fazla 4 sözcük) komuta çevirir; uzun cümleler normal soru olarak işlenir. */
export function voiceCommand(text: string, allowed: VoiceCommand[]): VoiceCommand | null {
  const clean = text.toLocaleLowerCase("tr").replace(/[.,!?;:،؟"“”«»]+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean || clean.split(" ").length > 4) return null;
  const padded = ` ${clean} `;
  for (const command of allowed) if (COMMANDS[command].some((word) => padded.includes(` ${word} `) || clean === word)) return command;
  return null;
}
