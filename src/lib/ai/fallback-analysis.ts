import { matchOutOfScopeDomain, matchStrongOutOfScope, outOfScopeSummary, type OutOfScopeDomain } from "@/lib/ai/out-of-scope";
import { matchSmallJob, smallJobAnalysis } from "@/lib/ai/small-jobs";
import { parseMatchPreference, priorityLabel } from "@/lib/ai/match-preference";
import type { AssistantAnalysis, AssistantCategory } from "@/lib/ai/assistant-schema";
import { matchPlaybook, playbookAnalysis } from "@/lib/ai/home-playbooks";

/**
 * Yapay zekâ servisine ulaşılamadığında (kota, ağ, anahtar) kullanıcıyı boş bırakmayan kural tabanlı
 * ilk değerlendirme. Teşhis koymaz; kategoriyi anahtar kelimelerden tahmin eder, güvenlik adımlarını
 * ve uygun hizmeti gösterir. Acil işaret varsa her zaman acil yönlendirme yapar.
 */

const normalize = (value: string) =>
  value
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

const turkishKeywords: Array<[Exclude<AssistantCategory, "unknown">, string[]]> = [
  ["electric", ["elektrik", "priz", "sigorta", "pano", "kablo", "lamba", "avize", "aydinlatma", "kacak akim", "salter", "anahtar yanmiyor", "isik", "zil", "diyafon", "interkom", "kapi otomatig", "hat cek", "ayri hat", "carpiyor", "ampul", "spot"]],
  ["plumbing", ["tesisat", "muslu", "batarya", "lavabo", "evye", "gider", "tikan", "tikali", "su kacag", "sizinti", "damlat", "damliyo", "klozet", "rezervuar", "sifon", "boru", "petek", "kalorifer", "radyator", "su kacir", "su damli", "su geliyo", "su gelmiyo", "su az geli", "su basti", "su bast", "su var", "islandi", "islak", "su sayac", "hidrofor", "tuvalet", "akiyo", "siziyor", "su siz", "gaz sayac", "tisli"]],
  ["white_goods", ["klima", "kombi", "sofben", "termosifon", "camasir makin", "bulasik", "buzdolab", "firin", "kurutma", "beyaz esya", "derin dondurucu", "aspirator", "davlumbaz", "ocak", "makine suyu", "makine calismiyo", "ankastre"]],
  ["locksmith", ["kilit", "kilid", "anahtar", "kapida kaldim", "disarida kaldim", "kapi acma", "cilingir", "barel", "kapi kilitli", "eve giremiyorum", "kapi kapandi", "iceride kaldi"]],
  ["cleaning", ["temizli", "temizle", "sildir", "hali", "koltuk", "kirli", "kirlen", "leke", "cam silme", "tasinma sonrasi", "insaat sonrasi", "sonrasi her yer toz", "her yer toz", "kuf", "rutubet", "yikama", "yikat"]],
  ["painting", ["boya", "badana", "duvarda catlak", "duvar catla", "rotus", "alci", "tavan lekesi", "su lekesi", "sari leke", "boya dokul", "siva dokul", "alci dokul", "boya kabar", "macun", "catlak"]],
  ["furniture", ["mobilya", "montaj", "duvara as", "duvara monte", "dolap", "gardirop", "ikea", "kurulum", "raf", "masa kurulumu", "tv duvara", "televizyon", "kornis", "ayna", "yatak", "baza"]],
  ["moving", ["nakliye", "tasima", "tasinma", "tasit", "tasinacak", "tasiyacag", "tasinacag", "tasinmak", "ev tasi", "esya tasi", "evden eve", "koli"]],
  ["pool_garden", ["havuz", "bahce", "cim", "agac", "budama", "budat", "sulama", "yaprak", "peyzaj"]],
  ["renovation", ["tadilat", "fayans", "seramik", "parke", "mutfak yenile", "banyo yenile", "yenilemek", "seramik yap", "kartonpiyer", "laminant", "laminat", "zemin kapla", "zemin dose", "dosetmek", "gicird", "fayans", "cam kirildi", "cam degis", "camci", "pencere cami", "kirik cam"]],
];

// Fuwi İngilizce, Arapça ve Rusça da konuşur: yapay zekâya ulaşılamadığında bu dillerde de doğru kategori ve
// acil durum yakalanmalı. Sözcükler yukarıdakiyle aynı biçimde sadeleştirilir (aksanlar, hemze, й/ё işaretleri).
// Eşit puanda listede önce gelen kategori kazanır; kısa ve başka sözcüklerin içinde geçen kökler kullanılmaz.
const intlKeywords: Array<[Exclude<AssistantCategory, "unknown">, string[]]> = [
  ["electric", ["electric", "socket", "power outlet", "fuse", "circuit breaker", "wiring", "light switch", "chandelier", "power cut", "no power",
    "электри", "розетк", "предохранител", "проводк", "выключател", "люстр", "нет света",
    "كهرباء", "كهربا", "مقبس", "فيشة", "قاطع كهرب", "اسلاك", "انارة", "لمبة", "ثريا"]],
  ["plumbing", ["plumb", "leak", "pipe", "faucet", "sink", "drain", "clog", "blocked toilet", "toilet", "water heater",
    "сантех", "протека", "течет", "капает", "труб", "смесител", "раковин", "засор", "унитаз", "канализац", "бойлер",
    "سباك", "تسريب", "تسرب", "انبوب", "ماسورة", "حنفية", "مغسلة", "بالوعة", "انسداد", "مسدود", "مرحاض", "سخان"]],
  ["white_goods", ["air condition", "air-con", "aircon", "washing machine", "dishwasher", "fridge", "refrigerator", "oven", "tumble dryer", "freezer", "appliance",
    "кондиционер", "стиральн", "посудомо", "холодильник", "духовк", "сушильн", "морозильн", "бытовой техник",
    "مكيف", "تكييف", "غسالة", "جلاية", "ثلاجة", "براد", "فرن", "نشافة", "مجفف", "فريزر"]],
  ["locksmith", ["locksmith", "locked out", "door lock", "lost my key", "lost key", "keys inside", "open the door", "door won't open",
    "замок", "замка", "ключ", "дверь не открыва", "захлопнул", "вскрыть двер", "открыть двер",
    "قفل", "مفتاح", "مفاتيح", "فتح الباب", "الباب مقفل"]],
  ["cleaning", ["clean", "carpet", "sofa", "stain", "window wash", "mould", "mold",
    "уборк", "убрать квартир", "чистк", "мойка окон", "ковер", "ковр", "диван", "пятн", "плесен",
    "تنظيف", "نظافة", "سجاد", "كنب", "بقع", "عفن"]],
  ["painting", ["paint", "plaster", "ceiling stain", "wall repair",
    "покрас", "краск", "штукатур", "побел",
    "دهان", "طلاء", "صبغ", "جبس", "معجون"]],
  ["furniture", ["furniture", "assembl", "wardrobe", "shelf", "shelves", "ikea", "mount the tv", "tv on the wall", "wall mount",
    "мебел", "сборк", "собрать", "шкаф", "полк", "икеа", "повесить телевизор",
    "اثاث", "تركيب", "خزانة", "دولاب", "ايكيا", "تعليق التلفزيون"]],
  ["moving", ["moving house", "move house", "movers", "relocat", "removal", "moving my",
    "переезд", "перевез", "грузчик", "перевозк",
    "نقل اثاث", "نقل العفش", "عفش", "انتقال", "نقل"]],
  ["pool_garden", ["pool", "garden", "lawn", "trees", "prune", "pruning", "hedge", "irrigation", "landscap",
    "бассейн", "газон", "дерев", "обрезк", "полив", "садов",
    "مسبح", "حديقة", "عشب", "اشجار", "تقليم"]],
  ["renovation", ["renovat", "tiles", "tiling", "parquet", "flooring", "remodel", "refurbish",
    "капитальный ремонт", "ремонт квартир", "плитк", "паркет", "ламинат", "отделк",
    "ترميم", "تجديد", "بلاط", "سيراميك", "باركيه", "ارضيات"]],
];

const categoryKeywords: Array<[Exclude<AssistantCategory, "unknown">, string[]]> = turkishKeywords.map(([category, words]) => [
  category,
  [...words, ...(intlKeywords.find(([intl]) => intl === category)?.[1] ?? []).map(normalize)],
]);

const emergencyKeywords = [
  "gaz kokusu", "dogalgaz kokusu", "yanik kokusu", "duman", "yangin", "kivilcim", "elektrik carpti",
  "carpildi", "su baskini", "su basti", "tavan coktu", "cokme", "karbonmonoksit", "bas agrisi ve mide bulantisi",
  "cocuk kilitli", "bebek iceride",
  ...[
    "smell gas", "smells of gas", "smell of gas", "gas smell", "gas leak", "on fire", "caught fire", "fire in", "house fire", "smoke", "sparks", "sparking", "burning smell", "electric shock", "electrocut",
    "flooding", "flooded", "burst pipe", "ceiling collapse", "collapsed", "carbon monoxide", "child locked", "baby locked", "locked inside",
    "запах газа", "пахнет газом", "утечка газа", "пожар", "дым", "искрит", "искры", "горит", "ударило током", "удар током", "затопил", "потоп",
    "прорвало трубу", "обрушил", "угарный газ", "ребенок заперт", "ребенок внутри",
    "رائحة غاز", "رائحة الغاز", "ريحة غاز", "ريحة الغاز", "تسرب غاز", "تسرب الغاز", "تسريب غاز", "حريق", "دخان", "شرارة", "شرار", "صعق",
    "كهربني", "فيضان", "انفجار ماسورة", "انهيار", "انهار", "اول اكسيد الكربون", "طفل محبوس", "طفل في الداخل",
  ].map(normalize),
];

const safeFirstStepsByCategory: Record<AssistantCategory, string[]> = {
  electric: ["Sorunlu hattın sigortasını panodan kapat.", "Islak elle priz, anahtar veya kabloya dokunma.", "Yanık izi ya da ısınma varsa o hattı kullanmayı bırak."],
  plumbing: ["Ana su vanasını ya da ilgili ara vanayı kapat.", "Su elektrik prizlerine yaklaşıyorsa o odanın sigortasını kapat.", "Sızıntının olduğu yeri havluyla kurulayıp fotoğrafını çek."],
  white_goods: ["Cihazın fişini çek.", "Su bağlantılı cihazsa musluğunu kapat.", "Hata kodu varsa ekranın fotoğrafını çek."],
  locksmith: ["İçeride çocuk, yaşlı ya da ocakta yemek varsa 112'yi ara.", "Kapıyı zorlamaya çalışma; kilit ve kasa zarar görebilir.", "Kimlik veya ev sahipliğini gösterebileceğin bir belgeyi hazırla."],
  cleaning: ["Temizlenecek alanın ve varsa lekenin fotoğrafını çek.", "Hassas yüzeyleri (mermer, ahşap) not et.", "Evde evcil hayvan varsa bunu belirt."],
  painting: ["Boyanacak odaların yaklaşık m² ölçüsünü not et.", "Nem veya küf izi varsa fotoğrafla; önce nem kaynağı çözülmeli.", "Eşyaların taşınıp taşınmayacağını belirle."],
  furniture: ["Ürünün marka ve model bilgisini ve kutu fotoğrafını hazırla.", "Duvara montaj gerekiyorsa duvarın beton mu alçı mı olduğunu öğren.", "Parçaların eksiksiz olduğunu kontrol et."],
  moving: ["Taşınacak eşyaların listesini ve kat bilgisini hazırla.", "Asansör olup olmadığını iki adreste de not et.", "Kırılacak eşyaları ayrı belirt."],
  pool_garden: ["Alanın yaklaşık büyüklüğünü ve fotoğrafını hazırla.", "Havuzda su rengi değiştiyse kullanımını durdur.", "Sulama sistemi varsa vanasını kapat."],
  renovation: ["Yenilenecek alanın ölçülerini ve fotoğraflarını hazırla.", "Taşıyıcı duvara müdahale gerekip gerekmediğini kendin belirlemeye çalışma.", "Bina yönetiminin çalışma saatlerini öğren."],
  unknown: ["Sorunun görüldüğü yerin net bir fotoğrafını çek.", "Ne zaman başladığını ve ne sıklıkla olduğunu not et.", "Su, elektrik veya gaz söz konusuysa ilgili vanayı/sigortayı kapat."],
};

const avoidByCategory: Partial<Record<AssistantCategory, string[]>> = {
  electric: ["Sigortayı bantlayıp sürekli açık tutma.", "Uzman olmadan pano içini açma."],
  plumbing: ["Tıkanıklıkta kimyasalları karıştırma."],
  white_goods: ["Cihazın arka kapağını açma."],
  locksmith: ["Tanımadığın kişilere ödeme yapıp kapı açtırma."],
  renovation: ["Taşıyıcı duvar ya da kolon kırma."],
};

const issueByCategory: Record<AssistantCategory, string> = {
  electric: "Elektrik tesisatı veya aydınlatma ile ilgili bir sorun",
  plumbing: "Su tesisatı, sızıntı veya tıkanıklık",
  white_goods: "Klima veya beyaz eşya arızası ya da bakımı",
  locksmith: "Kapı açma veya kilit işlemi",
  cleaning: "Temizlik ihtiyacı",
  painting: "Boya, badana veya duvar onarımı",
  furniture: "Mobilya montajı veya kurulum",
  moving: "Eşya taşıma veya nakliye",
  pool_garden: "Havuz veya bahçe bakımı",
  renovation: "Ev tadilatı veya yenileme",
  unknown: "Sorunun türü net değil",
};

// Kategoriler arasında geçen genel sözcükler (su, leke, koltuk, duvar) yerine
// açıkça belirtilen işin amacına öncelik ver. Aciliyet ayrı kontrol edilir.
function detectExplicitServiceIntent(haystack: string): AssistantCategory | null {
  // Cihaz için hat/priz çektirme elektrik işidir ("klima için ayrı hat").
  if (/(hat cek|ayri hat|ayri sigorta|priz cek|hat lazim|hat gerek|hat istiyor)/.test(haystack)) return "electric";
  // Islak yüzeyden çarpılma elektrik acilidir, tesisat değil.
  if (/(carpiyor|carpti|elektrik veriyor|karincalan)/.test(haystack)) return "electric";
  // Kombi ve şofben cihaz servisi (FUWU: Klima & Beyaz Eşya); petek/kalorifer hattı tesisat kalır.
  if (/\b(kombi|sofben|termosifon)\w*/.test(haystack)) return "white_goods";
  // Cihaz adı geçiyorsa su/koku sözcükleri cihazı tesisata çevirmez ("bulaşık makinesi altta su bırakıyor").
  if (/(bulasik|camasir|kurutma) makin|buzdolab|derin dondurucu/.test(haystack) && !/(tasi|tasin|nakliy|koli|montaj|kurulum)/.test(haystack)) return "white_goods";
  if (/\b(saç|sac) boya/.test(haystack)) return "unknown";
  if (/\bklima\w*/.test(haystack) && /(damlat|su |sizint|bakim|kacir)/.test(haystack)) return "white_goods";
  if (/\b(televizyon\w*|tv)\b/.test(haystack) && /(duvar\w*|montaj)/.test(haystack) && /(as\w*|montaj|tak\w*)/.test(haystack)) return "furniture";
  if (/\b(koltuk|kanepe|mobilya)\w*/.test(haystack) && /(baska adrese|nakli\w*|tasit\w*|tasiy\w*|tasima\b)/.test(haystack)) return "moving";
  if (/\b(tavan|duvar)\w*/.test(haystack) && /(boya|badana)/.test(haystack) && /(dokul\w*|nem|rotus|boyat\w*)/.test(haystack)) return "painting";
  return null;
}

// Kısa kökler (çim, kir, ışık…) yalnızca sözcük başında sayılır: "kazancımı" çime, "seçim" çime gitmez.
const shortKeywordPatterns = new Map<string, RegExp>();
function keywordHit(haystack: string, keyword: string) {
  // Arapça ön ekler (ال، م) kökü sözcük ortasına taşıdığı için kural yalnızca Latin harfli köklere uygulanır.
  if (keyword.length > 4 || !/^[a-z]+$/.test(keyword)) return haystack.includes(keyword);
  let pattern = shortKeywordPatterns.get(keyword);
  if (!pattern) { pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u"); shortKeywordPatterns.set(keyword, pattern); }
  return pattern.test(haystack);
}

export function detectCategory(text: string): AssistantCategory {
  const haystack = normalize(text).replace(/([a-z])(iyo|uyo)\b/g, "$1$2r");
  const explicitIntent = detectExplicitServiceIntent(haystack);
  if (explicitIntent) return explicitIntent;
  let best: AssistantCategory = "unknown";
  let bestScore = 0;
  for (const [category, keywords] of categoryKeywords) {
    const score = keywords.reduce((total, keyword) => total + (keywordHit(haystack, keyword) ? 1 : 0), 0);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  if (best !== "unknown") return best;
  // Yazım hatası toleransı: tek kelimelik Türkçe anahtar sözcüklere 1 harf mesafedeki sözcükler ("sigort", "elektrk", "klma").
  return fuzzyCategory(haystack);
}

/** Levenshtein ≤ 1 (6+ harfli hedeflerde) ya da hedefin bir harfi eksik yazılmış hâli: ucuz ve deterministik. */
function editDistanceAtMostOne(a: string, b: string) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
const fuzzyTargets: Array<[Exclude<AssistantCategory, "unknown">, string[]]> = turkishKeywords.map(([category, keywords]) => [category, keywords.filter(k => /^[a-z]+$/.test(k) && k.length >= 5)]);
function fuzzyCategory(haystack: string): AssistantCategory {
  const tokens = haystack.split(/[^a-z0-9]+/).filter(t => t.length >= 4);
  for (const token of tokens) {
    for (const [category, targets] of fuzzyTargets) {
      if (targets.some(target => editDistanceAtMostOne(token, target) || (token.length >= 5 && target.startsWith(token.slice(0, -1)) && editDistanceAtMostOne(token, target.slice(0, token.length))))) return category;
    }
  }
  return "unknown";
}

// Tek kelimeyle yakalanamayan acil durumlar: iki işaretin aynı mesajda birlikte geçmesi aranır.
// Kaçırılan bir acil durum, gereksiz bir uyarıdan çok daha pahalıdır; kurallar bu yüzden geniş tutulur.
const emergencyPatterns: RegExp[] = [
  /gaz\w*\s+(koku|kok|kacag|kacir|sizdir|sizinti)/,
  /(koku|kokuyor)\w*.{0,30}gaz\b|gaz\w*.{0,40}(kokuyor|kokusu|koku\b|tisliyor|tislama)/,
  /\balev(?!\s+alm)|tutustu|yangin/,
  /(pano|sigorta|priz|kablo|kutu|cihaz|makine|motor)\w*.{0,40}(yaniyor|yaniyo\b|yandi|duman|kivilcim|cizirti|\beriyo|yanik koku)/,
  /(kombi|ocak|sofben|firin|buzdolabi|klima)\w*.{0,40}(duman|kivilcim|\balev(?!\s+alm)|patla|\beriyo|yanik koku|is kokusu|\byaniyo\w* (ve|,)? ?koku)/,
  /(yanik|plastik) koku\w*.{0,40}(priz|pano|kablo|sigorta|anahtar|cihaz|makine|buzdolabi|firin|klima)/,
  /elektrik\w*\s+carp|carpti|carpildi/,
  // Su + elektrik aynı yerde (MASTER PROMPT Faz 6: water near electrical equipment).
  /(priz|pano|sigorta|kablo|uzatma|elektrik)\w*.{0,30}(islan|su geldi|suya|su icinde|su doldu|su daml)/,
  /(su|sizinti|damla)\w*.{0,30}(prize|panoya|kabloya|elektrik(li)? (cihaz|kablo|pano))/,
  // Yapısal hasar: taşıyıcı eleman; duvardaki ince çatlak boya işidir, buraya girmez.
  /(kolon|kiris|tasiyici duvar|tavan)\w*.{0,25}(catladi|catlak buyu|egildi|ayrildi|cokuyor|sarkti|dokuluyor)/,
  // Karbon monoksit belirtileri: yanan cihaz + baş ağrısı/bulantı/baş dönmesi.
  /(kombi|soba|sofben|ocak)\w*.{0,40}(bas\w* agri|bulan|bas\w* don|bayil|sersem)/,
  /(bas\w* agri|bulan|bas\w* don)\w*.{0,40}(kombi|soba|sofben|baca)/,
  /boru\w*\s+patla|su\w*\s+bas(ti|kini|iyor)/,
  /(tavan|duvar|balkon|kolon)\w*\s+(coktu|cokuyor|catirdi)/,
  /(cocu[kg](?!\s+odas)|bebe[kg]|yasli|annem|babam)\w*.{0,60}(kilitli|iceride kaldi|mahsur|kapi kapandi)/,
  /(kilitli|iceride kaldi|mahsur|kapi kapandi).{0,60}(cocu[kg](?!\s+odas)|bebe[kg]|yasli)/,
  // Asansörde/odada mahsur kalan kişi (uzman senaryosu x-026): 112/itfaiye, kapsam dışı dalı ezer.
  /mahsur kald|asansor\w*.{0,30}(kaldim|kaldik|sikis|icinde)/,
];

export function hasEmergencySignal(text: string) {
  const haystack = normalize(text);
  return emergencyKeywords.some(keyword => haystack.includes(keyword)) || emergencyPatterns.some(pattern => pattern.test(haystack));
}

/** Mesaj ev hizmeti değilse alanını döner; ev hizmeti sinyali veya acil durum varsa null. */
export function detectOutOfScope(message: string): OutOfScopeDomain | null {
  if (!message.trim() || hasEmergencySignal(message)) return null;
  // "Saç boyası", "araba lastiği" gibi ifadeler ev hizmeti anahtar kelimesi içerse de kapsam dışıdır.
  const strong = matchStrongOutOfScope(message);
  if (strong) return strong;
  if (detectCategory(message) !== "unknown") return null;
  return matchOutOfScopeDomain(message);
}

export function buildFallbackAnalysis(input: { message: string; history?: string[]; categoryHint?: AssistantCategory | null }): AssistantAnalysis {
  // Son mesaj önceliklidir: "Evimi temizletmek istiyorum" önceki "su damlıyor" yüzünden tesisata gitmez.
  // Geçmiş yalnızca son mesaj kendi başına bir iş anlatmıyorsa ("evet", "yarın olur") kullanılır; en yeniden geriye.
  const own = detectCategory(input.message);
  // Kapsam dışı istek (araba, yazılım, ödev…): "ayrıntı yaz" diye oyalanmaz, kapsam cevabı verilir.
  const outOfScope = detectOutOfScope(input.message);
  const previous = own === "unknown" && !outOfScope ? [...(input.history ?? [])].reverse().map(detectCategory).find(found => found !== "unknown") ?? "unknown" : "unknown";
  const detected = own !== "unknown" ? own : previous;
  const category = detected === "unknown" && input.categoryHint && !outOfScope ? input.categoryHint : detected;
  const emergency = hasEmergencySignal(own !== "unknown" ? input.message : [input.message, ...(input.history ?? [])].join(" "));
  const known = category !== "unknown";
  // Yalnızca tercih söylendi ("ucuz olsun", "en iyi puanlı"): tercih kaydedilir, iş sorulur; "anlayamadım" denmez.
  const preference = !known && !emergency && !outOfScope ? parseMatchPreference(input.message) : { priority: null, maxPriceMinor: null };
  const preferenceOnly = Boolean(preference.priority || preference.maxPriceMinor);

  // Sık görülen arızalar için uzman bilgisi (kombi basıncı, sigorta atması, tıkanıklık…): genel kategori
  // metni yerine o soruna özel güvenli adımlar. Son mesaj iş anlatmıyorsa ("evet", "Kadıköy") geçmişe bakılır.
  if (!emergency && !outOfScope) {
    // Geçmişte iş anlatan en son mesaj kullanılır (kategori seçimiyle aynı kural).
    const topic = own !== "unknown" || matchPlaybook(input.message) ? input.message
      : [...(input.history ?? [])].reverse().find(item => detectCategory(item) !== "unknown" || matchPlaybook(item)) ?? input.message;
    // Küçük iş (ampul, kireç, kombi basıncı…): usta zorunlu değil, önce güvenli adımlar; büyük/riskli işler playbook'a.
    const small = matchSmallJob(topic);
    if (small) return smallJobAnalysis(small);
    const playbook = matchPlaybook(topic, category);
    if (playbook) return playbookAnalysis(playbook);
  }

  return {
    summary: emergency
      ? "Anlattığın durum acil bir risk içerebilir. Önce kendi güvenliğini sağla."
      : known
        ? `Anlattıklarına göre bu bir “${issueByCategory[category].toLocaleLowerCase("tr-TR")}” gibi görünüyor. Aşağıdaki adımlar güvenle başlamanı sağlar; kesin değerlendirmeyi usta yerinde yapar.`
        : outOfScope
          ? outOfScopeSummary("tr", outOfScope)
          : preferenceOnly
            ? `Tamam: ${preference.priority ? priorityLabel[preference.priority].toLocaleLowerCase("tr-TR") : "bütçene uygun"} ustaları öne alırım${preference.maxPriceMinor ? ` (bütçe ${Math.round(preference.maxPriceMinor / 100)} TL)` : ""}. Ne iş var? Bir cümle yeter.`
            : "Sorunu tam anlayamadım. Biraz daha ayrıntı yazarsan ya da fotoğraf eklersen doğru hizmete yönlendirebilirim.",
    likelyIssue: emergency ? "Acil güvenlik riski olabilir (gaz, elektrik, su veya yapı)" : outOfScope ? "Ev hizmeti dışında bir istek" : issueByCategory[category],
    category,
    urgency: emergency ? "emergency" : known ? "medium" : "low",
    confidence: emergency ? 0.6 : known ? 0.45 : 0.15,
    safeFirstSteps: emergency
      ? ["Bulunduğun yerden uzaklaş ve başkalarını da uzaklaştır.", "Güvenliyse gaz, elektrik veya su ana vanasını/sigortasını kapat.", "112 Acil Çağrı'yı ara; gaz kokusunda 187 Doğal Gaz Acil'i ara."]
      : outOfScope ? [] : safeFirstStepsByCategory[category],
    avoidDoing: emergency
      ? ["Gaz kokusu varken ışık, çakmak veya elektrikli cihaz açma.", "Su baskınında prize ya da elektrikli cihaza dokunma."]
      : avoidByCategory[category] ?? [],
    professionalNeeded: known || emergency,
    emergencyMessage: emergency
      ? "Bu bir acil durum olabilir. 112'yi ara; gaz kokusunda 187'yi ara. Normal randevu bu durum için doğru çözüm değildir."
      : null,
    followUpQuestions: outOfScope ? [] : known
      ? ["Sorun ne zamandan beri var?", "Hangi ilçedesin?", "Bir fotoğraf ekleyebilir misin?"]
      : ["Sorun evin hangi bölümünde (mutfak, banyo, elektrik, kapı…)?", "Ne görüyorsun ya da ne duyuyorsun?", "Bir fotoğraf ekleyebilir misin?"],
    providerSearchRecommended: known && !emergency,
  };
}
