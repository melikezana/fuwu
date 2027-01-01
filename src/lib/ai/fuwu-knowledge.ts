import type { AssistantAnalysis } from "@/lib/ai/assistant-schema";
import type { AssistantAction } from "@/lib/ai/intents";
import { detectCategory, hasEmergencySignal } from "@/lib/ai/fallback-analysis";
import { foldText, playbookPrompt } from "@/lib/ai/home-playbooks";
import { onlineCardLive, paymentCopy } from "@/lib/commerce/payment-copy";
import { appRoutes } from "@/lib/constants/navigation";
import { isAuthSmsConfigured } from "@/lib/sms/availability";

/**
 * Fuwi'nin FUWU hakkındaki bilgisi: tek kaynak. Hem yapay zekâya talimat olarak verilir (uydurmasın diye),
 * hem de "ödeme nasıl", "kapı kodu ne" gibi platform sorularını yapay zekâya gitmeden, anında ve doğru
 * yanıtlamak için kullanılır. Metinler sitedeki SSS ile aynı kaynaktan (payment-copy) beslenir; kart ödemesi
 * açılınca cevaplar kendiliğinden değişir.
 */
/** Canlı ortamın durumu: cevaplar yalnızca gerçekten açık olan özellikleri anlatır. */
export type KnowledgeContext = { sms: boolean; commission: number; customerFee: number };

/** Sunucu bağlamı bilinmiyorsa (ör. birim testi): uzun vadeli varsayılanlar. Canlıda analyze rotası Admin ayarlarını geçirir. */
const defaultContext = (): KnowledgeContext => ({ sms: isAuthSmsConfigured(), commission: 10, customerFee: 5 });

type Fact = {
  id: string;
  topic: string;
  answer: (pay: ReturnType<typeof paymentCopy>, ctx: KnowledgeContext) => string;
  steps?: string[];
  action?: AssistantAction;
  /** Sadeleştirilmiş metinde aranır (foldText). */
  patterns: RegExp[];
};

const ordersAction: AssistantAction = { type: "orders", href: appRoutes.orders, label: "Siparişlerimi aç" };
const supportAction: AssistantAction = { type: "support", href: appRoutes.contact, label: "Bize yaz" };

export const fuwuFacts: Fact[] = [
  {
    id: "fuwi",
    topic: "Fuwi kim",
    answer: () => "Ben Fuwi, FUWU'nun yapay zekâ asistanıyım. Sorununu yazarak, mikrofona konuşarak ya da fotoğrafını göstererek anlatırsan ilk değerlendirmeyi yapar, güvenli ilk adımları söyler ve sana uygun sabit fiyatlı hizmeti, ustayı ve en yakın boş saati bulurum. Kesin teşhisi usta yerinde koyar.",
    patterns: [/\b(sen kimsin|sen nesin|kimsin sen)\b/, /fuwi (kim|nedir|ne yapar|ne ise)/, /\b(bot|robot) musun|yapay zeka misin|insan misin|gercek (kisi|insan) mi/],
  },
  {
    id: "tip",
    topic: "Bahşiş",
    answer: () => "Bahşiş zorunlu değil; fiyat baştan sabittir ve ustaya ödediğin tutar işin tamamını kapsar. Memnun kaldıysan en değerli teşekkür, iş bitince verdiğin puan ve yorumdur; ustanın sonraki işlerini o belirler.",
    patterns: [/bahsis/, /\btip (ver|birak)/],
  },
  {
    id: "what-is-fuwu",
    topic: "FUWU nedir",
    answer: () => "FUWU, İstanbul'da evin her işi için güvenilir usta bulduğun uygulama. Teklif toplamak ve pazarlık yok: hizmeti sabit fiyatla seçer, ustanın gerçek takviminden saatini alırsın. Ustalar belgeleriyle doğrulanır; kapıda Face ID ve kapı koduyla doğru kişinin geldiğini bilirsin. Derdini yaz ya da söyle, gerisini ben ayarlayayım.",
    patterns: [/\bfuwu\w*.{0,15}(nedir|ne demek|ne is yapar|ne yapar|kimdir|ne ise yarar)/, /armut\w*.{0,25}(fark|gibi|yerine|neden)|neden fuwu|fuwu(yu)? (neden|niye) (kullan|seceyim|tercih)/, /(diger|baska) (uygulama|site)\w*.{0,20}fark/],
  },
  {
    id: "how-it-works",
    topic: "FUWU nasıl çalışır",
    answer: pay => `Hizmetini seçersin, kapsamını ve sabit fiyatını baştan görürsün; ilçende çalışan ustalardan birini ve boş saatini seçip adresini yazarsın. Usta yola çıkınca canlı konumunu görürsün; kapıda kayıtlı telefonunda Face ID ile onay verir, sen kapı kodunu verince iş başlar. ${pay.journey}`,
    steps: ["Bana sorununu anlat ya da Hizmetler'den seç.", "Ustanı ve saatini seç, adresini yaz.", "Usta gelince kapı kodunu ver; iş bitince öde ve onayla."],
    patterns: [/(fuwu|fuwi|uygulama|site|sistem)\w*.{0,25}(nasil (calis|isli|kullan)|ne ise yarar|nedir\b)/, /nasil (siparis|randevu|rezervasyon) (ver|olustur|al|yap)/, /nasil (hizmet|usta) (al|bul|cagir|ayarla)/, /nasil calisiyor(sunuz|nuz)?\b/],
  },
  {
    id: "earnings",
    topic: "Usta kazancı",
    answer: pay => `${pay.earnings} Fiyatlarını ve çalışma saatlerini Usta Paneli'nden kendin belirlersin.`,
    patterns: [/(kazanc|hak edis|hakedis)\w*/, /usta(ya|lar)?\b.{0,20}(para|odeme)\w*.{0,15}(nasil|ne zaman|alir|gecer)/, /(parami|odememi) (nasil|ne zaman) al/],
  },
  {
    id: "provider-jobs",
    topic: "Usta: işler nasıl gelir",
    answer: (_, ctx) => `Teklif vermezsin, teklif parası da ödemezsin: müşteri hizmetini sabit fiyatla, takviminden boş saatini seçip satın alır. Yeni randevu anında bildirim${ctx.sms ? " ve SMS" : ""} olarak gelir; Usta Paneli › Siparişler'de görürsün. Takviminde ne kadar boş saat açarsan o kadar iş gelir.`,
    patterns: [/\b(is|isler|isleri|musteri|musteriler)\b.{0,15}(nasil|nereden|ne zaman) (gel|bul|dus)/, /nasil (is|musteri) (al|bul|gel)\w*/, /teklif (vermem|vermeli|vermek zorunda|veriyor mu(yum)?)\b/],
  },
  {
    id: "provider-calendar",
    topic: "Usta: takvim ve çalışma saatleri",
    answer: () => "Çalışma günlerini ve saatlerini Usta Paneli › Takvim'den belirlersin; müşteri yalnızca açık saatlerine randevu alır. Gelemeyeceğin saati kapatırsan çakışma olmaz.",
    patterns: [/(takvim|calisma (saat|gun)|musaitlik|izin gun)\w*.{0,25}(nasil|ayarla|degis|kapat|ac|belirle|guncelle)/],
  },
  {
    id: "reminder",
    topic: "Randevu hatırlatması",
    answer: () => "Randevudan 1 saat önce sana ve ustana bildirim gider. Usta yola çıkmadan Face ID ile doğrular; yola çıkınca canlı konumunu sipariş ekranında izlersin.",
    action: ordersAction,
    patterns: [/hatirlat|(randevu|is)\w*.{0,20}(unut|haber ver|bildirim gel)/],
  },
  {
    id: "payment",
    topic: "Ödeme",
    answer: pay => pay.how,
    patterns: [/\bodeme(yi|ler)?\b/, /\bode(r|yecegim|yecek|nir|meli)\w*\b.{0,20}(nasil|ne zaman|kime|nereye)/, /(nasil|ne zaman|kime).{0,15}\bode/, /(kredi karti|kart(la|i)?|nakit|iban|havale|eft|taksit|pesin)\w*.{0,25}(gecer|kabul|olur|var mi|odeyebilir|ode|mi)/, /parayi (kime|ne zaman|nasil)/, /kapida mi (ode|odu|odeyecegim)|kapida (odeme|odenir|oduyorum)|odem\w* nasil (oluyor|olacak|yapiliyor)/],
  },
  {
    id: "extra-work",
    topic: "İş sırasında ek iş",
    answer: () => "İş sırasında ek bir şey çıkarsa (ör. sifon değişimi, ikinci priz) usta bunu uygulamada ek iş olarak ekler (listeden ya da “Diğer” ile tutar yazarak); ne yapılacağını ve tutarını sipariş ekranında görürsün. Sen onaylamadan tutara eklenmez; onaylarsan toplam anında güncellenir, reddedersen usta o işi yapmaz. Usta önce kalemi önerir, sonra yapar.",
    patterns: [/\b(ek|ekstra|fazladan|ilave) (is|isler|durak|parca|kalem)\b/, /\b(is|tamir) (sirasinda|ortasinda).{0,30}(cikarsa|cikti|ekle)/, /\busta.{0,25}\b(ek|ekstra)\b.{0,20}(ekle|isterse|derse|cikarsa)/],
  },
  {
    id: "price",
    topic: "Fiyat ve ek ücret",
    answer: (pay, ctx) => `Fiyatlar hizmet sayfasında sabit paket olarak baştan yazar; seçtiğin ekstraların fiyatı da önceden bellidir. İş sırasında ek bir şey çıkarsa usta uygulamada ek iş olarak önerir; tutarı görürsün, onayın olmadan ek ücret çıkmaz. ${ctx.customerFee > 0 ? `Hizmet bedeli: ${pay.fee}` : "Pilot dönemde ayrıca hizmet bedeli yok; gördüğün fiyat ödediğin fiyattır."} Sorununu yazarsan uygun hizmeti ve başlangıç fiyatını göstereyim.`,
    patterns: [/\b(fiyat|ucret)(lar|ler|i)?\b.{0,25}(nasil belirle|sabit mi|degisir mi|neden|ne kadar|nereden)/, /(ek|ekstra|fazla) (ucret|para)|sonradan (para|ucret)|hizmet bedeli|komisyon|kdv|fatura/],
  },
  {
    id: "door-code",
    topic: "Kapı kodu",
    answer: () => "Kapı kodu, ustanın gerçekten yanında olduğunu doğrular. Usta kapıya gelip kayıtlı telefonunda Face ID ile onay verir; ikinizin konumu yan yana görününce 6 haneli kod sipariş ekranında kendiliğinden çıkar. Konum çalışmıyorsa sipariş ekranında “Konum çalışmıyor mu?” → “Usta yanımda, kodu göster”e dokun. Kodu yalnızca usta yanındayken söyle; hizmet bu kodla başlar.",
    action: ordersAction,
    patterns: [/kapi kod|teslim kod|baslama kod|(6|alti) haneli/, /\bkod(u)?\b.{0,20}(gelmedi|cikmadi|nerede|gorunmuyor|nedir|ne ise|neden|niye|kime|soyle)/, /usta gelince (ne yap|ne olacak|kod)|kod mu verecegim|kodu mu verecegim/],
  },
  {
    id: "account",
    topic: "Hesap ve giriş",
    answer: (_, ctx) => `Giriş şifresizdir: ${ctx.sms ? "e-postana ya da telefonuna gelen kodla" : "e-postana gelen kodla ya da bağlantıyla"} (sitede ayrıca Google hesabınla) girersin. Kod gelmediyse bir dakika bekleyip yeniden iste ve e-postanın gereksiz (spam) klasörüne de bak. Hesabını silmek istersen Hesabım › Hesabı sil; süren bir siparişin varsa önce tamamlanması ya da iptali gerekir.`,
    patterns: [/giris yapamiyorum|(kod|sms|mail|e-?posta)\w*.{0,15}(gelmiyor|gelmedi|ulasmadi)|nasil (uye|kayit|giris)|uye ol|hesap (ac|olustur)|sifre(m|mi)?\b/, /hesab(im|imi|i)?\b.{0,15}(sil|kapat|dondur)|(uyelik|uyelig)\w*.{0,10}(cik|sil|iptal|kapat)|kisisel veri|kvkk/],
  },
  {
    id: "rescue",
    topic: "Usta gelmezse / iptal ederse",
    answer: () => "Usta gelemeyecekse randevuyu işe başlamadan iptal eder; sana anında haber gelir, ücret alınmaz ve sipariş ekranındaki “Başka Usta Bul” ile aynı hizmet için ilçende takvimi açık başka ustaları seçersin. Usta haber vermeden gelmediyse sipariş ekranından “Sorun Bildir › Usta gelmedi” de; destek kaydı açılır, ekibimiz ustayla görüşür ve sana döner. Sık iptal eden ustalar yayından incelemeye alınır.",
    action: ordersAction,
    patterns: [/usta\w*.{0,15}(gelmedi|gelmezse|gelmiyor|gelmedi mi|ortada yok|ektı|ekti|iptal et(ti|erse))/, /(randevu|is)\w*.{0,15}(iptal edildi|iptal etti|ekildi)\b/],
  },
  {
    id: "cancel",
    topic: "İptal ve saat değişikliği",
    answer: pay => `Usta hizmete başlayana kadar siparişini Siparişlerim'den ücretsiz iptal edebilirsin. Saati değiştirmek istersen sipariş ekranından ustana yaz; uymazsa iptal edip yeni bir saat seçebilirsin. ${pay.cancelMoney}`,
    action: ordersAction,
    patterns: [/\biptal\b|\biptal (et|edebilir)|vazgec/, /(randevu|siparis|saat|tarih)\w*.{0,20}(degis|ertele|kaydir|ileri al|geri al)/, /\bertele/],
  },
  {
    id: "face-id",
    topic: "Face ID doğrulaması",
    answer: () => "Usta yola çıkmadan önce ve kapıda işe başlamadan önce kayıtlı telefonunda Face ID ya da parmak iziyle onay verir. Böylece işi, siparişi kabul eden ustanın (ya da kayıtlı ekip üyesinin) kendi telefonuyla başlattığı doğrulanır. Bu bir cihaz onayıdır; ustanın kimliği ayrıca başvuruda belgelerle incelenir. Yüz verisi telefondan çıkmaz, FUWU'ya gelmez.",
    patterns: [/face ?id|yuz tanima|parmak izi|biyometri/, /(gelen (kisi|adam)|kapidaki).{0,25}(usta mi|gercek|dogru kisi)/, /usta(nin)? kimli\w*.{0,20}(dogrula|kontrol|nasil)/],
  },
  {
    id: "location",
    topic: "Canlı konum",
    answer: () => "Usta “Yola Çıktım” dediğinde haritada canlı konumunu ve tahmini varış süresini görürsün. İş sürerken ustanın konumu açık olmak zorunda. Senin konumun yalnızca sipariş sürerken, kapı kodunun doğru anda çıkması için kullanılır; konum geçmişi tutulmaz.",
    action: ordersAction,
    patterns: [/canli konum|haritada (gor|takip)/, /\bkonum(um|umu|u)?\b.{0,25}(neden|niye|paylas|izin|aciliyor|kim gor|guvenli|istiyor)/],
  },
  {
    id: "provider-docs",
    topic: "Usta başvurusunda istenen belgeler",
    answer: (_, ctx) => `Usta başvurusunda kimlik kartının ön ve arka yüzü, e-Devlet'ten barkodlu adli sicil kaydı (son 3 ay) ve mesleki belge istenir; elektrik, doğal gaz ve klimada MYK ya da ustalık belgesi gerekir. Belgeleri telefonla fotoğraflayıp sohbette yüklersin, onaydan sonra Face ID'ni eklersin. Başvuru, teklif ve üyelik ücretsiz; ${ctx.commission > 0 ? `yalnızca tamamlanan işten %${ctx.commission} komisyon alınır` : "pilot dönemde komisyon da yok"}. Başlamak için “usta olmak istiyorum” yaz.`,
    patterns: [/(hangi|ne|neler|gerekli|lazim)\w*.{0,15}belge|belge\w*.{0,20}(gerek|lazim|neler|hangi|istiyor)/, /adli sicil|\bmyk\b|mesleki yeterlilik|ustalik belgesi|vergi levha/, /usta(lik)?\w*.{0,20}(sart|kosul)/],
  },
  {
    id: "trust",
    topic: "Ustaların güvenilirliği",
    answer: () => "Ustalar başvuruda kimlik ve telefonla doğrulanır; mesleki belgeler gerektiğinde ekibimizce incelenir ve ancak onaylanan usta yayına alınır. Kapıda ustanın kayıtlı telefonunda Face ID onayı ve kapı kodu istenir. Yorumları yalnızca o işi yaptırmış müşteriler yazabilir.",
    patterns: [/(usta(lar)?|kisi(ler)?|calisan(lar)?)\w*.{0,20}(guvenilir|guvenli mi|kontrol ediliyor|dogrulan|sabika|belge)/, /guvenilir mi|guvenebilir miyim|dolandir/],
  },
  {
    id: "reviews",
    topic: "Puan ve yorum",
    answer: () => "İş bitince ustayı puanlayıp yorum yazabilirsin; yorumu yalnızca o işi yaptırmış müşteri yazabilir. Usta da seni puanlar (nezaket, adres doğruluğu, iletişim).",
    patterns: [/\b(puan|yorum)\w*.{0,20}(nasil|ver|yaz|gercek|sahte)/, /degerlendir(me|ebilir)/],
  },
  {
    id: "contact-provider",
    topic: "Ustayla iletişim",
    answer: () => "Sipariş ekranından ustana mesaj yazarsın; usta da aynı yerden döner. Numaralarınız birbirinize görünmez. Kapı kodunu ve ödeme bilgisini de aynı ekranda görürsün.",
    action: ordersAction,
    patterns: [/usta(m|mi|ya|yla|yi|nin)?\b.{0,12}(ara(yabilir|mak)|arama|yaz(abilir|mak)|mesaj|iletisim|numara|telefon|ulas)/, /(mesaj at|yazis|ulas)\w*.{0,12}usta/],
  },
  {
    id: "support",
    topic: "Destek ve şikâyet",
    answer: () => "Sipariş ekranındaki “Sorun Bildir” alanından kayıt açabilir ya da İletişim sayfasından bize yazabilirsin; ekibimiz döner. Can ya da mal güvenliğini tehdit eden bir durum varsa önce 112'yi ara.",
    action: supportAction,
    patterns: [/uygulama\w* (acilm|donuyor|donup|cokuyor|kapaniyor|calismiyor|hata veriyor)|giris yapamiyorum|kod gelmiyor|sayfa (donup|donuyor|acilm)/, /sikayet|sorun bildir|musteri hizmet|canli destek|destek (al|ekib|hatt)|kime (ulas|yaz|basvur)|yetkili(yle)? (gorus|konus)/],
  },
  {
    id: "quality",
    topic: "Memnuniyet ve hasar",
    answer: () => "İş beklediğin gibi olmadıysa tamamlanma onayı vermeden önce sipariş ekranındaki “Sorun Bildir” ile kayıt aç; ekibimiz ustayla birlikte inceler. Fotoğraf eklemen incelemeyi hızlandırır.",
    action: supportAction,
    patterns: [/\bgaranti|memnun (kalmaz|degil|olmaz)|(kotu|eksik|yarim) (is|birak)|hasar|zarar ver|(kirdi|bozdu|cizdi)\b/],
  },
  {
    id: "districts",
    topic: "Hizmet bölgesi",
    answer: () => "Şu an İstanbul'da hizmet veriyoruz. İlçeni yazarsan o bölgede çalışan ustaları ve en yakın boş saati göstereyim.",
    patterns: [/hangi (ilce|semt|sehir|bolge|il(ler|lerde|de)?)\b/, /nerelerde|istanbul disi|(ankara|izmir|bursa|antalya|kocaeli)\w*.{0,20}(var mi|hizmet|gel)/, /(ilce|semt)\w*.{0,15}(hizmet|var mi|geliyor mu)/],
  },
  {
    id: "timing",
    topic: "Ne zaman gelir",
    answer: () => "Ustaların boş saatleri takvimlerinde görünür; ilçene göre bugün ya da en yakın uygun saati gösteririm. Ne yaptırmak istediğini ve ilçeni yazar mısın? Verilmiş bir siparişin varsa ustanın konumunu ve varış süresini Siparişlerim'de görürsün.",
    patterns: [/(bugun|hemen|ayni gun|aksam|gece|hafta sonu|pazar|cumartesi|yarin)\w*.{0,25}(gelir mi|gelebilir|var mi|calisiyor mu|musait|bakar mi)/, /ne zaman gel(ir|ebilir)\b/],
  },
];

const base: Omit<AssistantAnalysis, "summary" | "likelyIssue" | "safeFirstSteps"> = {
  category: "unknown", urgency: "low", confidence: 0.9, avoidDoing: [], professionalNeeded: false, emergencyMessage: null, followUpQuestions: [], providerSearchRecommended: false,
};

/** İstemcide: mesaj bir platform sorusu mu (ilçe sormadan doğrudan gönderilir). */
export function isPlatformQuestion(message: string) {
  if (!message.trim() || hasEmergencySignal(message) || detectCategory(message) !== "unknown") return false;
  const folded = foldText(message);
  return fuwuFacts.some(item => item.patterns.some(pattern => pattern.test(folded)));
}

/**
 * Platform sorusunu yerel bilgiyle yanıtlar. Mesaj bir arıza ya da iş anlatıyorsa (kategori bulunuyorsa) veya acil
 * işaret varsa null döner: o mesaj yapay zekâya / arıza değerlendirmesine gider.
 */
export function answerPlatformQuestion(message: string, card = onlineCardLive(), ctx: KnowledgeContext = defaultContext()): { analysis: AssistantAnalysis; action?: AssistantAction } | null {
  if (!message.trim() || hasEmergencySignal(message) || detectCategory(message) !== "unknown") return null;
  const folded = foldText(message);
  const fact = fuwuFacts.find(item => item.patterns.some(pattern => pattern.test(folded)));
  if (!fact) return null;
  const pay = paymentCopy(card);
  return {
    analysis: { ...base, summary: fact.answer(pay, ctx), likelyIssue: fact.topic, safeFirstSteps: fact.steps ?? [] },
    ...(fact.action ? { action: fact.action } : {}),
  };
}

/** Kategori rehberi: modelin doğru kategoriyi seçmesi için Türkiye'deki günlük ifadeler. */
const categoryGuide = [
  "electric: priz, sigorta/kaçak akım rölesi, avize, lamba, aydınlatma, kablo, elektrik kesintisi",
  "plumbing: musluk/batarya, lavabo-gider-klozet tıkanıklığı, rezervuar, su kaçağı, boru, petek/kalorifer, donmuş boru",
  "white_goods: klima, kombi, şofben/termosifon, çamaşır ve bulaşık makinesi, buzdolabı, fırın",
  "locksmith: kapıda kalma, kilit/barel değişimi, kapı açma",
  "cleaning: ev/ofis temizliği, taşınma ve inşaat sonrası temizlik, cam, halı-koltuk yıkama (halı yıkama da cleaning)",
  "painting: boya badana, alçı, rötuş, küf ve nem sonrası boya",
  "furniture: mobilya montajı, TV/raf/ayna duvara asma, perde-korniş",
  "moving: evden eve nakliye, eşya taşıma",
  "pool_garden: havuz bakımı, bahçe/çim/ağaç budama, sulama",
  "renovation: fayans, seramik, parke, mutfak/banyo yenileme, tadilat",
].join("\n");

/** Her istekte giden çekirdek bilgi: en sık sorulan dört kural, tek satırda. */
const fuwuCore = (pay: ReturnType<typeof paymentCopy>) =>
  `Hizmet sabit fiyatlıdır, teklif ve pazarlık yoktur. ${pay.journey} İş başlayana kadar iptal ücretsizdir. Ek iş ancak müşteri onaylarsa ücrete eklenir. Sorun olursa destek ekibine yazılır.`;

/** Modele gidecek en fazla bu kadar FUWU kuralı seçilir (mesajla eşleşenler). */
export const KNOWLEDGE_MAX_FACTS = 3;

/**
 * Sistem talimatına eklenen bilgi bölümü.
 *
 * Mesaj verilirse yalnızca o mesajla ilgili bölüm gider: eşleşen en fazla üç FUWU kuralı ve mesajın kategorisine ait
 * uzman notları. Canlı ölçüm (Aralık 2026): her istekte ~6.400 girdi jetonu gidiyordu, ortalama yanıt 5,2 sn idi ve
 * dakikalık jeton sınırı beş istekte doluyordu; bu bölümün tamamı (13 bin karakter) her mesaja ekleniyordu.
 * Mesaj verilmezse tam metin döner (belge ve testler için).
 */
export function fuwuKnowledgePrompt(card = onlineCardLive(), ctx: KnowledgeContext = defaultContext(), message?: string) {
  const pay = paymentCopy(card);
  const line = (fact: Fact) => `- ${fact.topic}: ${fact.answer(pay, ctx)}`;
  if (message !== undefined) {
    const folded = foldText(message);
    const matched = fuwuFacts.filter(fact => fact.patterns.some(pattern => pattern.test(folded))).slice(0, KNOWLEDGE_MAX_FACTS);
    const category = detectCategory(message);
    const notes = category !== "unknown" ? playbookPrompt(category) : "";
    return `

FUWU: İstanbul'da evin her işi sabit fiyatla, ustanın gerçek takviminden, güvenle. Sen bu deneyimin sesisin: hızlı, net, kısa.
${fuwuCore(pay)}
${matched.length ? `\nİLGİLİ FUWU KURALLARI (yalnızca bunlara dayan):\n${matched.map(line).join("\n")}\n` : ""}
Burada olmayan bir FUWU kuralı, fiyat, süre ya da kampanya uydurma; bilmiyorsan destek ekibine yazmasını öner.
FUWU'nun işleyişiyle ilgili soruda: category "unknown", professionalNeeded false, providerSearchRecommended false.

KATEGORİ REHBERİ (category alanı için):
${categoryGuide}
${notes ? `\nUZMAN NOTLARI (dayanak bilgidir, kesin teşhis değildir):\n${notes}\n` : ""}`;
  }
  const facts = fuwuFacts.map(line).join("\n");
  return `

FUWU'NUN VİZYONU: İstanbul'da evin her işi tek dokunuşla, güvenle çözülsün. Müşteri teklif toplamaz, pazarlık
etmez: hizmeti sabit fiyatla, ustanın gerçek takviminden satın alır (Trendyol / Migros Hemen kolaylığında).
Usta teklif parası ödemez, işine odaklanır. Güven üç katmanlı: belgeyle doğrulanmış usta, kapıda Face ID,
yan yana konumda açılan kapı kodu. Sen bu deneyimin sesisin: hızlı, net, sıcak ve güven veren.

FUWU HAKKINDA BİLDİKLERİN (yalnızca bunlara dayan; burada olmayan bir FUWU kuralı, fiyat, süre ya da kampanya uydurma):
${facts}

FUWU'nun nasıl çalıştığıyla ilgili sorular (ödeme, iptal, kapı kodu, Face ID, konum, usta olmak, destek) kapsam içidir:
summary alanında yukarıdaki bilgiyle kısa ve net cevap ver; category "unknown", professionalNeeded false,
providerSearchRecommended false olsun. Bilgin yoksa tahmin etme; destek ekibine yazmasını öner.

KATEGORİ REHBERİ (category alanı için):
${categoryGuide}

UZMAN NOTLARI (Türkiye'deki evlerde sık sorunlar; dayanak bilgidir, kullanıcının durumuna uyarlayarak kullan):
${playbookPrompt()}

ÜSLUP: Nokta atışı. summary en fazla 2-3 kısa cümle; giriş cümlesi, tekrar ve gereksiz açıklama yok.
Türkçede samimi "sen" dili kullan. Önce kullanıcının asıl sorusunu yanıtla, sonra
gerekiyorsa en fazla iki net soru sor (ilçe, ne zamandan beri, marka/model, fotoğraf). Aynı soruyu tekrar sorma;
önceki mesajlarda verilen bilgiyi kullan. Fotoğraf varsa gördüğün şeyi kısaca söyle (ör. "fotoğrafta sifonun
altında su birikmiş görünüyor"). Kış aylarında kombi, petek ve donan borular sık görülür; bunu dikkate al.`;
}
