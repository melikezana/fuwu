import type { FuwiLocale } from "@/lib/ai/locale";

// Fuwi sohbetinin metinleri: Türkçe (varsayılan), İngilizce, Arapça (sağdan sola) ve Rusça.
// Yapay zekâ yanıtları sunucuda aynı dille üretilir; hizmet, ilçe ve belge adları katalogdaki gibi kalır.

export const FUWI_LANGS: { code: FuwiLocale; label: string; name: string; speech: string; intl: string }[] = [
  { code: "tr", label: "TR", name: "Türkçe", speech: "tr-TR", intl: "tr-TR" },
  { code: "en", label: "EN", name: "English", speech: "en-US", intl: "en-GB" },
  { code: "ar", label: "AR", name: "العربية", speech: "ar-SA", intl: "ar-u-nu-latn" },
  { code: "ru", label: "RU", name: "Русский", speech: "ru-RU", intl: "ru-RU" },
];

export const speechLang = (locale: FuwiLocale) => FUWI_LANGS.find(item => item.code === locale)?.speech ?? "tr-TR";
export const isRtl = (locale: FuwiLocale) => locale === "ar";


const tr = {
  title: "Ne lazım?", hint: "Dokun ve söyle", listening: "Dinliyorum… Bitince bekle, kendim gönderirim.", transcribing: "Yazıya çevriliyor…",
  noVoice: "Derdini yaz, gerisini Fuwi halletsin.", placeholderIdle: "ya da yaz…", placeholderChat: "Yaz ya da konuş…",
 photoNotice: "Fotoğraf yalnızca bu analiz için yapay zekâ sağlayıcısına gönderilir, saklanmaz; konum bilgisi fotoğraftan silinir.", specialDataNote: "Sağlık, inanç ya da köken gibi kişisel bilgileri yazmana gerek yok; bunları yapay zekâya göndermeden sildim, sadece evdeki sorun yeter.", deleteHistory: "Fuwi sohbet geçmişimi sil", deleteHistoryConfirm: "Fuwi ile geçmiş sohbetlerin kalıcı olarak silinecek. Devam edilsin mi?", historyDeleted: "Sohbet geçmişin silindi.", historyDeleteSignIn: "Geçmişi silmek için önce giriş yap; misafir sohbetleri zaten kaydedilmez.", historyDeleteFailed: "Silinemedi, biraz sonra tekrar dene.",
  photo: "Fotoğraf ekle", photoAdded: "Fotoğraf eklendi", photoRemove: "Fotoğrafı kaldır", photoAsk: "Fotoğraftaki sorunu değerlendirir misin?", degradedNote: "Şu an yapay zekâ yanıt veremedi; bu cevap FUWU'nun kural tabanlı güvenlik katmanından geldi.", imageIgnored: "Fotoğraf bu sefer değerlendirilemedi; sorunu bir cümleyle yazarsan yardımcı olurum.", photoFailed: "Fotoğraf okunamadı. JPEG ya da PNG bir fotoğraf seç.", micStart: "Konuşarak anlat", micStop: "Dinlemeyi durdur", send: "Gönder", restart: "Baştan başla", chat: "Fuwi sohbeti", search: "Fuwi'ye sor", input: "Ne lazım?", language: "Dil",
  jobAsk: "Ne iş var?",
  jobs: [{ label: "Tesisat", message: "Tesisatta sorun var, usta lazım" }, { label: "Elektrik", message: "Elektrikte sorun var, usta lazım" }, { label: "Temizlik", message: "Ev temizliği istiyorum" }, { label: "Kombi / klima", message: "Kombi ya da klimada sorun var, usta lazım" }, { label: "Boya", message: "Boya badana yaptırmak istiyorum" }, { label: "Montaj", message: "Mobilya montajı için usta lazım" }],
  quick: [{ label: "Tesisat", message: "Tesisatta sorun var, usta lazım" }, { label: "Temizlik", message: "Ev temizliği istiyorum" }],
  ustaChip: "Usta ol", ustaMessage: "Usta olmak istiyorum",
  thinking: "Fuwi düşünüyor…", listeningShort: "Dinliyorum…", askDistrict: "Hangi ilçedesin? Sana en yakın ustayı bulayım.", districtSearch: "Başka ilçe ara",
  rate: "Çok hızlı oldu. Birkaç saniye sonra tekrar dene.", failed: "Şu an yanıt veremedim. Bir kez daha dener misin?", offline: "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.",
  emergency: "Bu acil bir durum olabilir. Önce güvenliğini sağla ve 112'yi ara.", call112: "112'yi ara", call187: "187 Doğal Gaz Acil'i ara",
  askUs: "Usta bul, bana dön", askUsText: "Talebini ekibimize ilet; ilçende usta bulup sana dönelim.", askUsTopic: (service: string, district: string) => `Usta talebi: ${service} · ${district}`,
  bestReady: "En iyisi hazır.", sortBy: "Sırala", sort: { soon: "En erken", price: "En ucuz", distance: "En yakın", rating: "En iyi puan" }, overBudget: "Bütçenin üstünde", understood: (issue: string) => `Anladığım kadarıyla konu: ${issue.charAt(0).toLocaleLowerCase("tr-TR")}${issue.slice(1)}`, noSlot: (district: string) => `${district} için şu an boş saat bulamadım; hizmeti açıp başka gün seçebilirsin.`, noProvider: (district: string) => `${district} için bu işte takvimi açık usta henüz yok. Bize bırak, sana usta bulup dönelim; ya da yakın bir ilçeyi dene.`, services: "Uygun hizmetler",
  followUp: "Biraz daha anlatır mısın? Ne oldu, nerede?", priceFrom: (price: string) => `${price}'den`,
  suggested: (name: string) => `Önerilen usta: ${name}`, time: "Saat", price: "Fiyat", change: "Değiştir", payNote: "Ödeme iş bitince ustaya geçer", diagnosticNote: "Keşif ücreti. Ek iş çıkarsa onayınla eklenir.", confirm: "Onayla", more: (n: number) => `${n} seçenek daha`,
  today: "Bugün", tomorrow: "Yarın", orders: "Siparişinin durumunu, ustanın konumunu ve kapı kodunu Siparişlerim'de görebilirsin.", ordersLink: "Siparişlerimi aç",
  usta: {
    intro: "Başvuru 3 adım: bilgilerin, belgelerin, Face ID. Önce giriş yap, sonra buradan devam edelim.", login: "Giriş yap",
    approved: "Başvurun onaylandı, hoş geldin!", reviewing: "Başvurun elimizde, ekibimiz inceliyor.", start: "Başvuru 3 adım: bilgilerin, belgelerin, Face ID. Hangi işi yapıyorsun?",
    where: "Hangi ilçede çalışıyorsun?", name: "Adın soyadın?", nameInvalid: "Adını ve soyadını birlikte yaz (örn. Ahmet Yılmaz).", phone: "Cep telefonun?", phoneInvalid: "05XX XXX XX XX biçiminde cep telefonunu yaz.",
    phoneDone: "Telefonun zaten doğrulanmış.", smsSent: "Telefonuna 6 haneli bir kod gönderdim. Kodu yazar mısın?", codeInvalid: "Telefonuna gelen 6 haneli kodu yaz.", codeFailed: "Kod doğrulanamadı. Kodu kontrol edip yeniden yaz.",
    verified: "Telefonun doğrulandı.", smsDown: "SMS şu an gönderilemiyor. Başvurunu yine de alıyorum; ekibimiz seni bu numaradan arayarak doğrulayacak.",
    phoneExists: "Bu numara başka bir FUWU hesabına bağlı. O hesapla giriş yap ya da destek ekibine yaz.", smsRate: "Çok sık kod istendi. Bir dakika sonra tekrar dene.", otpExpired: "Kodun süresi doldu. Numaranı yeniden yaz, yeni kod göndereyim.",
    missing: "Bir bilgi eksik kaldı. Baştan alalım.", submitted: "Başvurun alındı.", submittedCall: "Başvurun alındı. Ekibimiz seni arayarak telefonunu doğrulayacak.", submitFailed: "Başvuru gönderilemedi. Biraz sonra tekrar dene.",
    stateFailed: "Başvuru bilgilerine şu an ulaşamadım. Biraz sonra tekrar dene.", docsDone: "Gerekli belgelerin tamam. Son adım Face ID.",
    docsAsk: (labels: string) => `Belgelerini yükle: ${labels}. Fotoğrafını çekmen yeter.`,
    docsSent: "Belgelerin başvuruna eklendi. Ekibimiz inceleyecek.", consent: "Başvurun için hangi verilerin, neden ve ne kadar süreyle işlendiğini anlatır.", consentButton: "Okudum, başvurumu gönder", form: "Başvuru formunu aç",
    placeholders: { name: "Adın soyadın", phone: "05XX XXX XX XX", code: "6 haneli kod" },
  },
  docs: {
    status: { missing: "Bekleniyor", uploaded: "Yüklendi", in_review: "İnceleniyor", approved: "Onaylandı", rejected: "Yeniden yükle", expired: "Süresi doldu" },
    optional: "isteğe bağlı", addIfAny: "Varsa ekle", ready: (n: number) => `${n} dosya hazır`, pick: "Belgeleri ekle", camera: "Fotoğraf çek", which: "Hangi belge?", remove: (name: string) => `${name} dosyasını çıkar`,
    placed: (n: number) => `${n} dosyayı türüne yerleştirdim.`, choose: (n: number) => `${n} dosyanın hangi belge olduğunu seç.`, sending: "Gönderiliyor…", sendN: (n: number) => `Belgeleri gönder (${n})`, sendEmpty: "Belge ekleyince gönder",
    preparing: "Hazırlanıyor…", failed: "Gönderilemedi. Tekrar dene.", unsorted: "Türü seçilecek dosyalar",
  },
  loc: {
    ask: "Neredesin? Konumunu kullanayım, sana en yakın ustayı bulayım.", use: "Konumumu kullan", locating: "Konumun bulunuyor…", orPick: "ya da ilçeni seç",
    change: "Konumu değiştir", privacy: "Konumun yalnızca sana en yakın ustayı bulmak için kullanılır ve bu cihazda saklanır.",
    errors: {
      denied: "Konum izni verilmedi. Tarayıcı ayarlarından izin verebilir ya da ilçeni seçebilirsin.", unavailable: "Konum alınamadı. Konum servisini açıp tekrar dene ya da ilçeni seç.",
      timeout: "Konum bulunamadı, çok uzun sürdü. Tekrar dene ya da ilçeni seç.", outside: "Şimdilik yalnızca İstanbul'da hizmet veriyoruz. İstanbul'daki ilçeni seçebilirsin.", unsupported: "Bu tarayıcı konum paylaşamıyor. İlçeni seç.",
    },
    away: (distance: string, minutes: number) => `${distance} · ~${minutes} dk`, km: "km", m: "m",
  },
  voice: {
    mute: "Sesli yanıtı kapat", unmute: "Sesli yanıtı aç", confirmHint: "Onaylamak için “onayla”, başka saat için “değiştir” de.",
    locationHint: "Konumunu kullanmam için “evet” de ya da ilçeni söyle.", currency: "lira", windowMissed: "İstediğin saatte boş usta yok; en yakın saat bu.",
    opening: "Ödeme sayfasını açıyorum.", stopped: "Tamam, buradayım.", interrupt: "Sözünü kes ve konuş",
  },
  order: {
    title: "Siparişi burada tamamlayalım", ask: "Adresini yaz ya da söyle; ödeme şeklini seç. Son adımda sözleşmeyi onaylayıp siparişi verirsin.",
    address: "Adres", addressHint: "Mahalle, sokak, bina no, kat, daire", useHere: "Konumumdan doldur", pay: "Ödeme", payDoor: "İş bitince ustaya öde · nakit ya da IBAN", payCard: "Kartla öde",
    note: "Ustaya not", noteHint: "Fuwi anlattıklarından hazırladı; düzenleyebilirsin.", go: "Son adıma geç", needAddress: "Adresini biraz daha ayrıntılı yazar mısın? Bina numarası ve daireyi ekle.",
    gotAddress: "Adresi aldım. Ödeme şeklini seçip “onayla” de.", legal: "Son adımda ön bilgilendirme formunu ve sözleşmeyi görüp onaylarsın.", opening: "Son adımı açıyorum.",
  },
  face: {
    subtitle: "İşe her başlarken yüzünle onaylarsın", ready: "Face ID hazır. Yüz verin telefonundan çıkmaz.", explain: "Müşterinin kapısında işe başlarken yüzünle ya da parmak izinle onaylarsın. Yüz verin telefonundan hiç çıkmaz.",
    unsupported: "Bu telefonda Face ID / parmak izi şu an açılamıyor: WhatsApp ya da Instagram içinden açtıysan bağlantıyı Safari ya da Chrome'a yapıştır; ekran kilidi kapalıysa aç. Sorun olmaz: işe çıkarken e-postana gelen kodla da doğrulayabilirsin.", failed: "Face ID eklenemedi. Tekrar dene.", waiting: "Bekleniyor…", add: "Face ID ekle",
    pending: "Başvurun onaylanınca son adım burada: Face ID'ni tek dokunuşla eklersin.",
  },
};

export type FuwiText = typeof tr;

const en: FuwiText = {
  title: "What do you need?", hint: "Tap and speak", listening: "Listening… Pause when you're done and I'll send it.", transcribing: "Transcribing…",
  noVoice: "Type your problem and let Fuwi handle the rest.", placeholderIdle: "or type…", placeholderChat: "Type or speak…",
 photoNotice: "The photo is sent to the AI provider only for this analysis and is not stored; location data is removed from it.", specialDataNote: "You do not need to share health, belief or origin details; I removed them before the AI saw the message. The home problem alone is enough.", deleteHistory: "Delete my Fuwi chat history", deleteHistoryConfirm: "Your past Fuwi chats will be permanently deleted. Continue?", historyDeleted: "Your chat history was deleted.", historyDeleteSignIn: "Sign in to delete history; guest chats are never saved.", historyDeleteFailed: "Could not delete, try again later.",
  photo: "Add a photo", photoAdded: "Photo added", photoRemove: "Remove photo", photoAsk: "Can you assess the problem in this photo?", degradedNote: "The AI could not answer right now; this reply comes from FUWU's rule-based safety layer.", imageIgnored: "The photo could not be assessed this time; describe the problem in a sentence and I'll help.", photoFailed: "Couldn't read the photo. Choose a JPEG or PNG.", micStart: "Speak your request", micStop: "Stop listening", send: "Send", restart: "Start over", chat: "Fuwi chat", search: "Ask Fuwi", input: "What do you need?", language: "Language",
  jobAsk: "What do you need?",
  jobs: [{ label: "Plumbing", message: "I have a plumbing problem and need a pro" }, { label: "Electrical", message: "I have an electrical problem and need a pro" }, { label: "Cleaning", message: "I need home cleaning" }, { label: "Boiler / AC", message: "My boiler or air conditioner has a problem and I need a pro" }, { label: "Painting", message: "I need painting done" }, { label: "Assembly", message: "I need furniture assembly" }],
  quick: [{ label: "Plumbing", message: "I have a plumbing problem and need a pro" }, { label: "Cleaning", message: "I need home cleaning" }],
  ustaChip: "Become a pro", ustaMessage: "I want to become a pro",
  thinking: "Fuwi is thinking…", listeningShort: "Listening…", askDistrict: "Which district are you in? I'll find the nearest pro.", districtSearch: "Search another district",
  rate: "That was quick. Try again in a few seconds.", failed: "I couldn't answer right now. Could you try once more?", offline: "Couldn't connect. Check your internet and try again.",
  emergency: "This may be an emergency. Get to safety first and call 112.", call112: "Call 112", call187: "Call 187 (gas emergency)",
  askUs: "Find me a pro", askUsText: "Send your request to our team; we'll find a pro in your district and get back to you.", askUsTopic: (service: string, district: string) => `Pro request: ${service} · ${district}`,
  bestReady: "Best match ready.", sortBy: "Sort", sort: { soon: "Earliest", price: "Cheapest", distance: "Nearest", rating: "Top rated" }, overBudget: "Over your budget", understood: (issue: string) => `Got it: ${issue.charAt(0).toLowerCase()}${issue.slice(1)}`, noSlot: (district: string) => `No free time in ${district} right now; open the service to pick another day.`, noProvider: (district: string) => `No pro has opened their calendar for this job in ${district} yet. Open the service to try another district, or check back later.`, services: "Matching services",
  followUp: "Could you tell me a bit more? What happened, and where?", priceFrom: (price: string) => `from ${price}`,
  suggested: (name: string) => `Suggested pro: ${name}`, time: "Time", price: "Price", change: "Change", payNote: "Payment goes to the pro after the job", diagnosticNote: "Diagnosis fee. Extra work is added only if you approve.", confirm: "Confirm", more: (n: number) => (n === 1 ? "1 more option" : `${n} more options`),
  today: "Today", tomorrow: "Tomorrow", orders: "You can see your order status, your pro's location and the door code in My Orders.", ordersLink: "Open my orders",
  usta: {
    intro: "Applying takes 3 steps: your details, documents, Face ID. Sign in first, then we continue here.", login: "Sign in",
    approved: "Your application is approved. Welcome!", reviewing: "We have your application; our team is reviewing it.", start: "Applying takes 3 steps: your details, documents, Face ID. What work do you do?",
    where: "Which district do you work in?", name: "Your full name?", nameInvalid: "Please write your first and last name (e.g. Ahmet Yılmaz).", phone: "Your mobile number?", phoneInvalid: "Write your Turkish mobile number as 05XX XXX XX XX.",
    phoneDone: "Your phone is already verified.", smsSent: "I sent a 6-digit code to your phone. Could you type it?", codeInvalid: "Type the 6-digit code you received.", codeFailed: "The code couldn't be verified. Check it and type it again.",
    verified: "Your phone is verified.", smsDown: "SMS can't be sent right now. I'll still take your application; our team will call this number to verify it.",
    phoneExists: "This number is linked to another FUWU account. Sign in with that account or contact support.", smsRate: "Too many code requests. Try again in a minute.", otpExpired: "The code expired. Type your number again and I'll send a new one.",
    missing: "Some information is missing. Let's start again.", submitted: "Your application has been received.", submittedCall: "Your application has been received. Our team will call you to verify your phone.", submitFailed: "The application couldn't be sent. Try again shortly.",
    stateFailed: "I can't reach your application right now. Try again shortly.", docsDone: "Your required documents are complete. Last step: Face ID.",
    docsAsk: (labels: string) => `Now the documents: ${labels}. Send them all at once or take photos; I'll sort them by type and add them to your application.`,
    docsSent: "I've organised your documents and added them to your application; our team will review them.", consent: "Explains which data is processed for your application, why and for how long (in Turkish).", consentButton: "I've read it, send my application", form: "Open the application form",
    placeholders: { name: "Full name", phone: "05XX XXX XX XX", code: "6-digit code" },
  },
  docs: {
    status: { missing: "Waiting", uploaded: "Uploaded", in_review: "In review", approved: "Approved", rejected: "Upload again", expired: "Expired" },
    optional: "optional", addIfAny: "Add if you have it", ready: (n: number) => `${n} file(s) ready`, pick: "Add documents", camera: "Take a photo", which: "Which document?", remove: (name: string) => `Remove ${name}`,
    placed: (n: number) => `I sorted ${n} file(s) by type.`, choose: (n: number) => `Choose which document ${n} file(s) are.`, sending: "Sending…", sendN: (n: number) => `Send documents (${n})`, sendEmpty: "Add documents to send",
    preparing: "Preparing…", failed: "Couldn't send. Try again.", unsorted: "Files to categorise",
  },
  loc: {
    ask: "Where are you? Let me use your location to find the nearest pro.", use: "Use my location", locating: "Finding your location…", orPick: "or choose your district",
    change: "Change location", privacy: "Your location is only used to find the nearest pro and is stored on this device.",
    errors: {
      denied: "Location permission wasn't granted. Allow it in your browser settings or choose your district.", unavailable: "Couldn't get your location. Turn on location services and try again, or choose your district.",
      timeout: "Finding your location took too long. Try again or choose your district.", outside: "For now we only serve Istanbul. You can choose a district in Istanbul.", unsupported: "This browser can't share location. Choose your district.",
    },
    away: (distance: string, minutes: number) => `${distance} · ~${minutes} min`, km: "km", m: "m",
  },
  voice: {
    mute: "Turn voice replies off", unmute: "Turn voice replies on", confirmHint: "Say “confirm” to book, or “change” for another time.",
    locationHint: "Say “yes” to use your location, or tell me your district.", currency: "lira", windowMissed: "No pro is free at the time you asked; this is the nearest time.",
    opening: "Opening the payment page.", stopped: "Okay, I'm here.", interrupt: "Interrupt and speak",
  },
  order: {
    title: "Let's finish your order here", ask: "Type or say your address and choose how to pay. You'll review the contract and place the order on the last step.",
    address: "Address", addressHint: "Neighbourhood, street, building no, floor, flat", useHere: "Fill from my location", pay: "Payment", payDoor: "Pay the pro after the job · cash or bank transfer", payCard: "Pay by card",
    note: "Note for the pro", noteHint: "Fuwi wrote this from what you said; you can edit it.", go: "Go to the last step", needAddress: "Could you add a bit more detail to the address? Include the building number and flat.",
    gotAddress: "Got your address. Choose how to pay and say “confirm”.", legal: "On the last step you'll see and accept the pre-information form and the contract.", opening: "Opening the last step.",
  },
  face: {
    subtitle: "Confirm with your face each time you start a job", ready: "Face ID is ready. Your face data never leaves your phone.", explain: "At the customer's door you confirm the start of the job with your face or fingerprint. Your face data never leaves your phone.",
    unsupported: "Face ID / fingerprint can't open here: if you opened this inside WhatsApp or Instagram, paste the link into Safari or Chrome; turn on your screen lock. No worries: you can also verify with the code sent to your e-mail when starting a job.", failed: "Face ID couldn't be added. Try again.", waiting: "Waiting…", add: "Add Face ID",
    pending: "Once your application is approved, the last step is here: add Face ID with one tap.",
  },
};

const ar: FuwiText = {
  title: "ماذا تحتاج؟", hint: "اضغط وتحدّث", listening: "أستمع… توقّف عند الانتهاء وسأرسل تلقائيًا.", transcribing: "جارٍ التحويل إلى نص…",
  noVoice: "اكتب مشكلتك ودع فوي يتولى الباقي.", placeholderIdle: "أو اكتب…", placeholderChat: "اكتب أو تحدّث…",
 photoNotice: "تُرسل الصورة إلى مزوّد الذكاء الاصطناعي لهذا التحليل فقط ولا تُحفظ؛ وتُحذف بيانات الموقع منها.", specialDataNote: "لا حاجة لمشاركة معلومات الصحة أو المعتقد أو الأصل؛ حذفتها قبل أن يراها الذكاء الاصطناعي. يكفي وصف مشكلة المنزل.", deleteHistory: "حذف سجل محادثاتي مع فوي", deleteHistoryConfirm: "سيتم حذف محادثاتك السابقة نهائيًا. هل تريد المتابعة؟", historyDeleted: "تم حذف سجل المحادثات.", historyDeleteSignIn: "سجّل الدخول لحذف السجل؛ محادثات الضيوف لا تُحفظ أصلًا.", historyDeleteFailed: "تعذّر الحذف، حاول لاحقًا.",
  photo: "أضف صورة", photoAdded: "تمت إضافة الصورة", photoRemove: "إزالة الصورة", photoAsk: "هل يمكنك تقييم المشكلة في هذه الصورة؟", degradedNote: "تعذّر على الذكاء الاصطناعي الرد الآن؛ هذا الرد من طبقة الأمان القائمة على القواعد في FUWU.", imageIgnored: "تعذّر تقييم الصورة هذه المرة؛ صف المشكلة بجملة وسأساعدك.", photoFailed: "تعذّرت قراءة الصورة. اختر صورة JPEG أو PNG.", micStart: "تحدّث بطلبك", micStop: "إيقاف الاستماع", send: "إرسال", restart: "البدء من جديد", chat: "محادثة فوي", search: "اسأل فوي", input: "ماذا تحتاج؟", language: "اللغة",
  jobAsk: "ما العمل المطلوب؟",
  jobs: [{ label: "سباكة", message: "عندي مشكلة في السباكة وأحتاج فنيًا" }, { label: "كهرباء", message: "عندي مشكلة في الكهرباء وأحتاج فنيًا" }, { label: "تنظيف", message: "أحتاج تنظيف المنزل" }, { label: "سخان / مكيف", message: "عندي مشكلة في السخان أو المكيف وأحتاج فنيًا" }, { label: "دهان", message: "أحتاج دهان المنزل" }, { label: "تركيب", message: "أحتاج تركيب أثاث" }],
  quick: [{ label: "سباكة", message: "عندي مشكلة في السباكة وأحتاج فنيًا" }, { label: "تنظيف", message: "أحتاج تنظيف المنزل" }],
  ustaChip: "انضم كفني", ustaMessage: "أريد أن أصبح فنيًا",
  thinking: "فوي يفكّر…", listeningShort: "أستمع…", askDistrict: "في أي منطقة أنت؟ سأجد لك أقرب فني.", districtSearch: "ابحث عن منطقة أخرى",
  rate: "كان ذلك سريعًا. حاول بعد ثوانٍ.", failed: "تعذّر الرد الآن. هل تحاول مرة أخرى؟", offline: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا.",
  emergency: "قد تكون هذه حالة طارئة. ابتعد عن الخطر أولًا واتصل بـ 112.", call112: "اتصل بـ 112", call187: "اتصل بـ 187 (طوارئ الغاز)",
  askUs: "ابحثوا لي عن فني", askUsText: "أرسل طلبك إلى فريقنا؛ سنجد فنيًا في منطقتك ونعود إليك.", askUsTopic: (service: string, district: string) => `طلب فني: ${service} · ${district}`,
  bestReady: "أفضل خيار جاهز.", sortBy: "ترتيب", sort: { soon: "الأبكر", price: "الأرخص", distance: "الأقرب", rating: "الأعلى تقييمًا" }, overBudget: "فوق ميزانيتك", understood: (issue: string) => `فهمت: ${issue}`, noSlot: (district: string) => `لا يوجد وقت متاح في ${district} الآن؛ افتح الخدمة لاختيار يوم آخر.`, noProvider: (district: string) => `لا يوجد بعد فني فتح جدوله لهذا العمل في ${district}. افتح الخدمة لتجربة حي آخر أو عد لاحقًا.`, services: "خدمات مناسبة",
  followUp: "هل يمكنك أن تخبرني بالمزيد؟ ماذا حدث وأين؟", priceFrom: (price: string) => `ابتداءً من ${price}`,
  suggested: (name: string) => `الفني المقترح: ${name}`, time: "الوقت", price: "السعر", change: "تغيير", payNote: "يُحوَّل الدفع للفني بعد إنجاز العمل", diagnosticNote: "رسوم المعاينة. أي عمل إضافي يُضاف بموافقتك فقط.", confirm: "تأكيد", more: (n: number) => `${n} خيارات أخرى`,
  today: "اليوم", tomorrow: "غدًا", orders: "يمكنك رؤية حالة طلبك وموقع الفني ورمز الباب في طلباتي.", ordersLink: "افتح طلباتي",
  usta: {
    intro: "يمكنك إكمال طلبك كاملًا هنا: بياناتك ووثائقك وبصمة الوجه. سجّل الدخول أولًا، ثم نكمل هنا.", login: "تسجيل الدخول",
    approved: "تمت الموافقة على طلبك، أهلًا بك!", reviewing: "طلبك لدينا وفريقنا يراجعه.", start: "رائع! ثلاث خطوات: بياناتك، وثائقك، بصمة الوجه. ما نوع عملك؟",
    where: "في أي منطقة تعمل؟", name: "اسمك الكامل؟", nameInvalid: "اكتب الاسم والكنية معًا (مثال: Ahmet Yılmaz).", phone: "رقم جوالك؟", phoneInvalid: "اكتب رقم جوالك التركي بصيغة 05XX XXX XX XX.",
    phoneDone: "رقم هاتفك موثّق مسبقًا.", smsSent: "أرسلت رمزًا من 6 أرقام إلى هاتفك. هل تكتبه؟", codeInvalid: "اكتب الرمز المكوّن من 6 أرقام.", codeFailed: "تعذّر التحقق من الرمز. تأكد منه واكتبه مجددًا.",
    verified: "تم التحقق من هاتفك.", smsDown: "لا يمكن إرسال الرسائل الآن. سأستلم طلبك على أي حال، وسيتصل بك فريقنا للتحقق.",
    phoneExists: "هذا الرقم مرتبط بحساب FUWU آخر. سجّل الدخول به أو راسل الدعم.", smsRate: "طلبات رمز كثيرة. حاول بعد دقيقة.", otpExpired: "انتهت صلاحية الرمز. اكتب رقمك مجددًا لأرسل رمزًا جديدًا.",
    missing: "هناك معلومة ناقصة. لنبدأ من جديد.", submitted: "تم استلام طلبك.", submittedCall: "تم استلام طلبك. سيتصل بك فريقنا للتحقق من هاتفك.", submitFailed: "تعذّر إرسال الطلب. حاول بعد قليل.",
    stateFailed: "تعذّر الوصول إلى طلبك الآن. حاول بعد قليل.", docsDone: "وثائقك المطلوبة مكتملة. الخطوة الأخيرة: بصمة الوجه.",
    docsAsk: (labels: string) => `الآن الوثائق: ${labels}. أرسلها كلها دفعة واحدة أو التقط صورها؛ سأرتبها حسب النوع وأضيفها إلى طلبك.`,
    docsSent: "رتّبت وثائقك وأضفتها إلى طلبك، وسيراجعها فريقنا.", consent: "يوضح البيانات التي تُعالَج لطلبك ولماذا وإلى متى (باللغة التركية).", consentButton: "قرأته، أرسل طلبي", form: "افتح نموذج الطلب",
    placeholders: { name: "الاسم الكامل", phone: "05XX XXX XX XX", code: "رمز من 6 أرقام" },
  },
  docs: {
    status: { missing: "بانتظار", uploaded: "تم الرفع", in_review: "قيد المراجعة", approved: "مقبول", rejected: "ارفع مجددًا", expired: "منتهي الصلاحية" },
    optional: "اختياري", addIfAny: "أضفه إن وجد", ready: (n: number) => `${n} ملف جاهز`, pick: "أضف الوثائق", camera: "التقط صورة", which: "أي وثيقة؟", remove: (name: string) => `إزالة ${name}`,
    placed: (n: number) => `رتّبت ${n} ملف حسب النوع.`, choose: (n: number) => `اختر نوع ${n} ملف.`, sending: "جارٍ الإرسال…", sendN: (n: number) => `أرسل الوثائق (${n})`, sendEmpty: "أضف وثائق لإرسالها",
    preparing: "جارٍ التجهيز…", failed: "تعذّر الإرسال. حاول مجددًا.", unsorted: "ملفات تحتاج تحديد النوع",
  },
  loc: {
    ask: "أين أنت؟ دعني أستخدم موقعك لأجد لك أقرب فني.", use: "استخدم موقعي", locating: "جارٍ تحديد موقعك…", orPick: "أو اختر منطقتك",
    change: "تغيير الموقع", privacy: "يُستخدم موقعك فقط للعثور على أقرب فني ويُحفظ على هذا الجهاز.",
    errors: {
      denied: "لم يُمنح إذن الموقع. اسمح به من إعدادات المتصفح أو اختر منطقتك.", unavailable: "تعذّر تحديد موقعك. فعّل خدمات الموقع وحاول مجددًا أو اختر منطقتك.",
      timeout: "استغرق تحديد الموقع وقتًا طويلًا. حاول مجددًا أو اختر منطقتك.", outside: "نخدم حاليًا إسطنبول فقط. يمكنك اختيار منطقة في إسطنبول.", unsupported: "هذا المتصفح لا يشارك الموقع. اختر منطقتك.",
    },
    away: (distance: string, minutes: number) => `${distance} · ~${minutes} د`, km: "كم", m: "م",
  },
  voice: {
    mute: "إيقاف الرد الصوتي", unmute: "تشغيل الرد الصوتي", confirmHint: "قل «تأكيد» للحجز أو «تغيير» لوقت آخر.",
    locationHint: "قل «نعم» لأستخدم موقعك أو أخبرني بمنطقتك.", currency: "ليرة", windowMissed: "لا يوجد فني متاح في الوقت الذي طلبته؛ هذا أقرب وقت.",
    opening: "أفتح صفحة الدفع.", stopped: "حسنًا، أنا هنا.", interrupt: "قاطِع وتحدّث",
  },
  order: {
    title: "لنكمل طلبك هنا", ask: "اكتب عنوانك أو قله واختر طريقة الدفع. في الخطوة الأخيرة تراجع العقد وتؤكد الطلب.",
    address: "العنوان", addressHint: "الحي، الشارع، رقم المبنى، الطابق، الشقة", useHere: "املأ من موقعي", pay: "الدفع", payDoor: "ادفع للفني بعد العمل · نقدًا أو تحويل بنكي", payCard: "الدفع بالبطاقة",
    note: "ملاحظة للفني", noteHint: "كتبها فوي مما قلته؛ يمكنك تعديلها.", go: "الانتقال إلى الخطوة الأخيرة", needAddress: "هل يمكنك إضافة تفاصيل أكثر للعنوان؟ أضف رقم المبنى والشقة.",
    gotAddress: "استلمت عنوانك. اختر طريقة الدفع وقل «تأكيد».", legal: "في الخطوة الأخيرة ترى نموذج المعلومات المسبقة والعقد وتوافق عليهما.", opening: "أفتح الخطوة الأخيرة.",
  },
  face: {
    subtitle: "تؤكد بوجهك في كل مرة تبدأ فيها العمل", ready: "بصمة الوجه جاهزة. بيانات وجهك لا تغادر هاتفك.", explain: "عند باب العميل تؤكد بدء العمل بوجهك أو ببصمتك. بيانات وجهك لا تغادر هاتفك أبدًا.",
    unsupported: "بصمة الوجه أو الإصبع غير مفعّلة على هذا الجهاز. فعّلها وحاول مجددًا.", failed: "تعذّرت إضافة بصمة الوجه. حاول مجددًا.", waiting: "بانتظار…", add: "أضف بصمة الوجه",
    pending: "بعد الموافقة على طلبك ستضيف بصمة الوجه هنا بلمسة واحدة.",
  },
};

const ru: FuwiText = {
  title: "Что вам нужно?", hint: "Нажмите и говорите", listening: "Слушаю… Сделайте паузу, и я отправлю сам.", transcribing: "Распознаю…",
  noVoice: "Опишите проблему, остальное сделает Fuwi.", placeholderIdle: "или напишите…", placeholderChat: "Напишите или скажите…",
 photoNotice: "Фото отправляется провайдеру ИИ только для этого анализа и не хранится; данные о местоположении из него удаляются.", specialDataNote: "Не нужно писать о здоровье, вере или происхождении; я удалил это до того, как ИИ увидел сообщение. Достаточно описать проблему в доме.", deleteHistory: "Удалить историю чатов с Fuwi", deleteHistoryConfirm: "Прошлые чаты с Fuwi будут удалены навсегда. Продолжить?", historyDeleted: "История чатов удалена.", historyDeleteSignIn: "Войдите, чтобы удалить историю; гостевые чаты не сохраняются.", historyDeleteFailed: "Не удалось удалить, попробуйте позже.",
  photo: "Добавить фото", photoAdded: "Фото добавлено", photoRemove: "Убрать фото", photoAsk: "Можешь оценить проблему на этом фото?", degradedNote: "ИИ сейчас не смог ответить; этот ответ — из правил безопасности FUWU.", imageIgnored: "Фото в этот раз оценить не удалось; опишите проблему одним предложением, и я помогу.", photoFailed: "Не удалось прочитать фото. Выбери JPEG или PNG.", micStart: "Сказать голосом", micStop: "Остановить", send: "Отправить", restart: "Начать заново", chat: "Чат Fuwi", search: "Спросить Fuwi", input: "Что вам нужно?", language: "Язык",
  jobAsk: "Что нужно сделать?",
  jobs: [{ label: "Сантехника", message: "Проблема с сантехникой, нужен мастер" }, { label: "Электрика", message: "Проблема с электрикой, нужен мастер" }, { label: "Уборка", message: "Нужна уборка дома" }, { label: "Котёл / кондиционер", message: "Проблема с котлом или кондиционером, нужен мастер" }, { label: "Покраска", message: "Нужно покрасить стены" }, { label: "Сборка", message: "Нужна сборка мебели" }],
  quick: [{ label: "Сантехника", message: "Проблема с сантехникой, нужен мастер" }, { label: "Уборка", message: "Нужна уборка дома" }],
  ustaChip: "Стать мастером", ustaMessage: "Хочу стать мастером",
  thinking: "Fuwi думает…", listeningShort: "Слушаю…", askDistrict: "В каком вы районе? Найду ближайшего мастера.", districtSearch: "Найти другой район",
  rate: "Слишком быстро. Попробуйте через несколько секунд.", failed: "Не удалось ответить. Попробуете ещё раз?", offline: "Нет соединения. Проверьте интернет и повторите.",
  emergency: "Возможно, это экстренная ситуация. Сначала обеспечьте безопасность и позвоните 112.", call112: "Позвонить 112", call187: "Позвонить 187 (газовая служба)",
  askUs: "Найдите мне мастера", askUsText: "Отправьте запрос нашей команде: мы найдём мастера в вашем районе и свяжемся с вами.", askUsTopic: (service: string, district: string) => `Запрос мастера: ${service} · ${district}`,
  bestReady: "Лучший вариант готов.", sortBy: "Сортировка", sort: { soon: "Раньше всех", price: "Дешевле", distance: "Ближе", rating: "Лучший рейтинг" }, overBudget: "Выше бюджета", understood: (issue: string) => `Понятно: ${issue.charAt(0).toLowerCase()}${issue.slice(1)}`, noSlot: (district: string) => `В районе ${district} сейчас нет свободного времени; откройте услугу и выберите другой день.`, noProvider: (district: string) => `В районе ${district} пока нет мастера с открытым расписанием для этой работы. Откройте услугу, чтобы выбрать другой район, или загляните позже.`, services: "Подходящие услуги",
  followUp: "Расскажете чуть подробнее? Что случилось и где?", priceFrom: (price: string) => `от ${price}`,
  suggested: (name: string) => `Рекомендуемый мастер: ${name}`, time: "Время", price: "Цена", change: "Изменить", payNote: "Оплата переходит мастеру после работы", diagnosticNote: "Плата за диагностику. Доп. работы — только с вашего согласия.", confirm: "Подтвердить", more: (n: number) => `Ещё вариантов: ${n}`,
  today: "Сегодня", tomorrow: "Завтра", orders: "Статус заказа, местоположение мастера и код двери — в разделе «Мои заказы».", ordersLink: "Мои заказы",
  usta: {
    intro: "Всю заявку можно оформить здесь: данные, документы и Face ID. Сначала войдите, затем продолжим здесь.", login: "Войти",
    approved: "Ваша заявка одобрена. Добро пожаловать!", reviewing: "Ваша заявка у нас, команда её рассматривает.", start: "Отлично! Три шага: данные, документы, Face ID. Чем вы занимаетесь?",
    where: "В каком районе вы работаете?", name: "Ваше имя и фамилия?", nameInvalid: "Напишите имя и фамилию (например, Ahmet Yılmaz).", phone: "Ваш мобильный номер?", phoneInvalid: "Укажите турецкий мобильный номер в формате 05XX XXX XX XX.",
    phoneDone: "Ваш телефон уже подтверждён.", smsSent: "Я отправил 6-значный код на ваш телефон. Введите его, пожалуйста.", codeInvalid: "Введите 6-значный код из SMS.", codeFailed: "Код не подтверждён. Проверьте и введите снова.",
    verified: "Телефон подтверждён.", smsDown: "Сейчас SMS не отправляются. Я всё равно приму заявку; наша команда позвонит на этот номер для проверки.",
    phoneExists: "Этот номер привязан к другому аккаунту FUWU. Войдите в него или напишите в поддержку.", smsRate: "Слишком много запросов кода. Попробуйте через минуту.", otpExpired: "Срок кода истёк. Введите номер снова, и я пришлю новый.",
    missing: "Не хватает данных. Начнём заново.", submitted: "Заявка принята.", submittedCall: "Заявка принята. Мы позвоним, чтобы подтвердить телефон.", submitFailed: "Не удалось отправить заявку. Попробуйте позже.",
    stateFailed: "Сейчас не удаётся получить данные заявки. Попробуйте позже.", docsDone: "Обязательные документы на месте. Последний шаг — Face ID.",
    docsAsk: (labels: string) => `Теперь документы: ${labels}. Отправьте всё сразу или сфотографируйте; я разложу их по типам и добавлю к заявке.`,
    docsSent: "Я упорядочил документы и добавил их к заявке; команда их проверит.", consent: "Объясняет, какие данные обрабатываются для заявки, зачем и как долго (на турецком).", consentButton: "Прочитал(а), отправить заявку", form: "Открыть форму заявки",
    placeholders: { name: "Имя и фамилия", phone: "05XX XXX XX XX", code: "6-значный код" },
  },
  docs: {
    status: { missing: "Ожидается", uploaded: "Загружено", in_review: "На проверке", approved: "Одобрено", rejected: "Загрузить снова", expired: "Истёк срок" },
    optional: "необязательно", addIfAny: "Добавьте, если есть", ready: (n: number) => `Файлов готово: ${n}`, pick: "Добавить документы", camera: "Сделать фото", which: "Какой документ?", remove: (name: string) => `Удалить ${name}`,
    placed: (n: number) => `Разложил по типам файлов: ${n}.`, choose: (n: number) => `Выберите тип для файлов: ${n}.`, sending: "Отправка…", sendN: (n: number) => `Отправить документы (${n})`, sendEmpty: "Добавьте документы",
    preparing: "Подготовка…", failed: "Не отправилось. Попробуйте снова.", unsorted: "Файлы без типа",
  },
  loc: {
    ask: "Где вы? Определю местоположение и найду ближайшего мастера.", use: "Определить местоположение", locating: "Определяю местоположение…", orPick: "или выберите район",
    change: "Изменить местоположение", privacy: "Местоположение используется только для поиска ближайшего мастера и хранится на этом устройстве.",
    errors: {
      denied: "Доступ к геолокации не предоставлен. Разрешите его в настройках браузера или выберите район.", unavailable: "Не удалось определить местоположение. Включите геолокацию и повторите или выберите район.",
      timeout: "Определение заняло слишком много времени. Повторите или выберите район.", outside: "Пока мы работаем только в Стамбуле. Выберите район Стамбула.", unsupported: "Этот браузер не передаёт местоположение. Выберите район.",
    },
    away: (distance: string, minutes: number) => `${distance} · ~${minutes} мин`, km: "км", m: "м",
  },
  voice: {
    mute: "Выключить голосовые ответы", unmute: "Включить голосовые ответы", confirmHint: "Скажите «подтвердить» для записи или «изменить» для другого времени.",
    locationHint: "Скажите «да», чтобы использовать местоположение, или назовите район.", currency: "лир", windowMissed: "В нужное время свободных мастеров нет; это ближайшее время.",
    opening: "Открываю страницу оплаты.", stopped: "Хорошо, я здесь.", interrupt: "Перебить и сказать",
  },
  order: {
    title: "Оформим заказ прямо здесь", ask: "Напишите или скажите адрес и выберите способ оплаты. На последнем шаге вы проверите договор и оформите заказ.",
    address: "Адрес", addressHint: "Район, улица, номер дома, этаж, квартира", useHere: "Заполнить по геолокации", pay: "Оплата", payDoor: "Оплата мастеру после работы · наличными или переводом", payCard: "Оплата картой",
    note: "Заметка для мастера", noteHint: "Фуви составил её по вашим словам; можно изменить.", go: "Перейти к последнему шагу", needAddress: "Уточните, пожалуйста, адрес: добавьте номер дома и квартиры.",
    gotAddress: "Адрес получен. Выберите способ оплаты и скажите «подтвердить».", legal: "На последнем шаге вы увидите предварительную информацию и договор и подтвердите их.", opening: "Открываю последний шаг.",
  },
  face: {
    subtitle: "Подтверждаете лицом каждый раз перед началом работы", ready: "Face ID готов. Данные лица не покидают телефон.", explain: "У двери клиента вы подтверждаете начало работы лицом или отпечатком. Данные лица никогда не покидают телефон.",
    unsupported: "На этом устройстве не настроены Face ID или отпечаток. Включите и повторите.", failed: "Не удалось добавить Face ID. Попробуйте снова.", waiting: "Ожидание…", add: "Добавить Face ID",
    pending: "После одобрения заявки вы добавите Face ID здесь одним нажатием.",
  },
};

export const FUWI_TEXT: Record<FuwiLocale, FuwiText> = { tr, en, ar, ru };

const ISTANBUL = "Europe/Istanbul";
const dayKey = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: ISTANBUL, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

/** "Bugün 17:00" / "Today 17:00" / "اليوم 17:00" / "Сегодня 17:00"; daha ilerisi o dilde tarih (İstanbul saati). */
export function slotLabelIn(locale: FuwiLocale, iso: string, now: number) {
  const intl = FUWI_LANGS.find(item => item.code === locale)?.intl ?? "tr-TR";
  const time = new Intl.DateTimeFormat(intl, { timeZone: ISTANBUL, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  const day = dayKey(Date.parse(iso));
  const text = FUWI_TEXT[locale];
  if (day === dayKey(now)) return `${text.today} ${time}`;
  if (day === dayKey(now + 86_400_000)) return `${text.tomorrow} ${time}`;
  return `${new Intl.DateTimeFormat(intl, { timeZone: ISTANBUL, day: "numeric", month: "long", weekday: "short" }).format(new Date(iso))} ${time}`;
}

// Sunucudan Türkçe gelen eşleşme gerekçeleri ve belge türleri (kod sabit, ad dile göre).
const REASONS: Record<Exclude<FuwiLocale, "tr">, Record<string, string>> = {
  en: { "En erken müsait": "Earliest available", "En yüksek puan": "Top rated", "En uygun fiyat": "Best price" },
  ar: { "En erken müsait": "الأقرب موعدًا", "En yüksek puan": "الأعلى تقييمًا", "En uygun fiyat": "أفضل سعر" },
  ru: { "En erken müsait": "Раньше всех", "En yüksek puan": "Лучший рейтинг", "En uygun fiyat": "Лучшая цена" },
};
const DOC_LABELS: Record<Exclude<FuwiLocale, "tr">, Record<string, string>> = {
  en: { identity: "ID document", qualification: "Professional qualification", criminal_record: "Criminal record certificate", business: "Business registration", authorized_service: "Authorised service certificate", hygiene: "Hygiene certificate" },
  ar: { identity: "وثيقة الهوية", qualification: "شهادة الكفاءة المهنية", criminal_record: "شهادة السجل العدلي", business: "تسجيل النشاط التجاري", authorized_service: "شهادة الخدمة المعتمدة", hygiene: "شهادة النظافة الصحية" },
  ru: { identity: "Удостоверение личности", qualification: "Профессиональная квалификация", criminal_record: "Справка о несудимости", business: "Регистрация бизнеса", authorized_service: "Сертификат авторизованного сервиса", hygiene: "Санитарный сертификат" },
};

export const reasonIn = (locale: FuwiLocale, reason: string) => (locale === "tr" ? reason : REASONS[locale][reason] ?? reason);
export const docLabelIn = (locale: FuwiLocale, code: string, label: string) => (locale === "tr" ? label : DOC_LABELS[locale][code] ?? label);
export const numberIn = (locale: FuwiLocale, value: number) => value.toLocaleString(FUWI_LANGS.find(item => item.code === locale)?.intl ?? "tr-TR", { maximumFractionDigits: 1 });

/** "350 m · ~3 dk", "1,2 km · ~8 dk" (birim ve ondalık dile göre). approx: ilçe merkezinden yaklaşık. */
export function distanceIn(locale: FuwiLocale, meters: number, approx = false) {
  const text = FUWI_TEXT[locale].loc;
  const intl = FUWI_LANGS.find(item => item.code === locale)?.intl ?? "tr-TR";
  const value = meters < 950 ? `${Math.max(100, Math.round(meters / 50) * 50)} ${text.m}` : `${(meters / 1000).toLocaleString(intl, { maximumFractionDigits: meters < 10_000 ? 1 : 0 })} ${text.km}`;
  const minutes = Math.max(3, Math.round((meters * 1.3) / 1000 / 20 * 60));
  return text.away(approx ? `~${value}` : value, minutes);
}

// Sesli komutlar (kısa cevaplar, her dilde): onayla, değiştir, diğer seçenekler, hayır/dur, konumumu kullan.
const COMMANDS = {
  confirm: ["onayla", "onaylıyorum", "onayliyorum", "evet", "tamam", "olur", "kabul", "rezervasyon yap", "confirm", "yes", "ok", "okay", "book", "book it", "نعم", "أكد", "اكد", "تأكيد", "موافق", "да", "подтвердить", "подтверждаю", "хорошо", "ок"],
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
  for (const command of allowed) if (COMMANDS[command].some(word => padded.includes(` ${word} `) || clean === word)) return command;
  return null;
}
