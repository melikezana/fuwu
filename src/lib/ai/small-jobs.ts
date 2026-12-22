import type { AssistantAnalysis, AssistantCategory } from "@/lib/ai/assistant-schema";
import { foldText } from "@/lib/ai/home-playbooks";

/**
 * Küçük işler: müşterinin birkaç dakikada, aletsiz ya da ev aletiyle, risksiz biçimde kendisinin halledebileceği
 * durumlar. Fuwi bunlarda dürüst davranır: "Bu küçük bir iş, önce şunu dene" der; olmazsa usta seçeneğini sunar.
 * Büyük/riskli işler (pano, gaz, cihaz içi, yük taşıyan yapı) burada ASLA yer almaz; onlar bilgi tabanı ve
 * acil durum kurallarıyla ustaya yönlendirilir.
 *
 * Kaynak: Thumbtack'in 2026 yapay zekâ deneyimi (önce teşhis, sonra usta), FUWU güven ilkesi
 * ("gereksiz randevu satma"). Metinler Türkçe, "sen" dili, en fazla 4 adım.
 */
export type SmallJob = {
  id: string;
  category: Exclude<AssistantCategory, "unknown">;
  issue: string;
  /** Sadeleştirilmiş metinde aranır; biri eşleşirse yeter. */
  patterns: RegExp[];
  /** Bu kelimelerden biri varsa küçük iş sayılmaz (ör. "ampul" + "kıvılcım"). */
  unless?: RegExp[];
  summary: string;
  steps: string[];
  avoid: string[];
  /** Hangi durumda ustaya bırakmalı. */
  callPro: string;
};

export const smallJobs: SmallJob[] = [
  {
    id: "bulb",
    category: "electric",
    issue: "Ampul değişimi",
    patterns: [/ampul/, /lamba(si|m)? (yanmiyor|yandi|patladi|bozuldu|degis)/],
    unless: [/kivilcim|duman|yanik koku|cat(i|la)|sigorta|kablo|priz|avize (montaj|tak|as)/],
    summary: "Bu küçük bir iş; çoğu zaman kendin halledersin.",
    steps: [
      "Anahtarı kapat ve ampulün soğumasını bekle.",
      "Eski ampulün üstündeki duy tipini (E27, E14, GU10) ve watt/lümen değerini not et; aynısını al.",
      "Yeni ampulü zorlamadan tak; sağlam bir tabure kullan, sandalyeye çıkma.",
    ],
    avoid: ["Islak elle ya da anahtar açıkken ampule dokunma.", "Yüksek tavanda merdivensiz uzanma."],
    callPro: "Yeni ampul de yanmıyorsa, duy kararmış ya da gevşemişse ya da avize sallanıyorsa elektrikçi gerekir.",
  },
  {
    id: "showerhead",
    category: "plumbing",
    issue: "Duş başlığı ya da musluk ucunda kireç",
    patterns: [/(dus basl|dus(un)? (az|zayif) ak|musluk uc|perlat|suzgec).*(kirec|tikan|az ak|zayif)/, /kirec(len)?mis (dus|musluk|basl)/, /dus basl\w* (kirec|tikan)/],
    unless: [/sizint|patla|su gelmiyor|sicak su/],
    summary: "Bu küçük bir iş; kireç çoğu zaman sirkeyle çözülür.",
    steps: [
      "Başlığı ya da musluk ucundaki süzgeci (perlatör) elle çevirerek çıkar.",
      "Yarı yarıya sirke ve ılık suda 30–60 dakika beklet, eski diş fırçasıyla delikleri temizle.",
      "Durulayıp geri tak; contayı yerine oturt.",
    ],
    avoid: ["Çamaşır suyu ile sirkeyi karıştırma.", "Delikleri iğneyle genişletme."],
    callPro: "Çıkmıyorsa, kireç bataryanın içindeyse ya da basınç evin her yerinde düşükse tesisatçı baksın.",
  },
  {
    id: "combi-topup",
    category: "white_goods",
    issue: "Kombi su basıncı düşük",
    patterns: [/kombi\w*.*(basinc|bar)/, /(basinc|bar).*kombi/],
    unless: [/gaz koku|koku|duman|su akit|sizdir|siziyor|damlat|hata kod|surekli dus|her gun dus|yine dus|tekrar dus|sifir|\b0\b|calismiyor|yanmiyor/],
    summary: "Bu küçük bir iş; basıncı kendin tamamlayabilirsin.",
    steps: [
      "Kombi kapalıyken alttaki doldurma vanasını yavaşça aç; ibre 1,5 bara gelince kapat.",
      "Kombiyi aç; petekler ısınınca hava sesi varsa petek pürjöründen hava al, sonra basıncı tekrar kontrol et.",
      "Basıncı 2,5 barın üstüne çıkarma.",
    ],
    avoid: ["Kombinin kapağını açma, gaz bağlantısına dokunma.", "Vanayı açık unutma."],
    callPro: "Basınç birkaç günde yine düşüyorsa gizli kaçak ya da genleşme tankı sorunu olabilir; kombi servisi gerekir.",
  },
  {
    id: "washer-intake",
    category: "white_goods",
    issue: "Çamaşır makinesi su almıyor",
    patterns: [/(camasir|bulasik) makin\w*.*(su almiyor|su gelmiyor|dolmuyor|doldurmuyor)/],
    unless: [/duman|yanik|koku|sizdir|su kacir|altina su/],
    summary: "Önce iki basit kontrol; çoğu zaman sorun makinede değil muslukta ya da filtrede.",
    steps: [
      "Makinenin arkasındaki su musluğunun tamamen açık olduğuna bak.",
      "Musluğu kapatıp hortumu sök; hortum ağzındaki küçük filtreyi fırçayla temizle, geri tak.",
      "Hortumun kıvrılmadığını ve kapağın tam kapandığını kontrol et.",
    ],
    avoid: ["Makinenin arka kapağını açma.", "Hortumu su açıkken sökme."],
    callPro: "Musluk açık ve filtre temizse su giriş vanası (selenoid) ya da kart arızası olabilir; servis gerekir.",
  },
  {
    id: "fridge-noise",
    category: "white_goods",
    issue: "Buzdolabı ses yapıyor",
    patterns: [/(buzdolab|dolap).*(ses|gurult|titre|vinla)/],
    unless: [/sogutmuyor|yanik|koku|duman|su akit/],
    summary: "Çoğu buzdolabı sesi ayardan gelir; önce bunlara bak.",
    steps: [
      "Dolabın dört ayağının yere tam bastığından emin ol; ön ayakları çevirerek dengele.",
      "Arka tarafın duvara dayanmadığını, üstünde ve içinde titreyen şişe/tabak olmadığını kontrol et.",
      "Kapağın iyi kapandığına ve içinin aşırı dolu olmadığına bak.",
    ],
    avoid: ["Arka kapağı ya da kompresör kapağını sökme."],
    callPro: "Ses metalik ya da sürekli tıkırtıysa, dolap soğutmuyorsa ya da ses kompresörden geliyorsa servis baksın.",
  },
  {
    id: "radiator-bleed",
    category: "plumbing",
    issue: "Petek üstü soğuk, altı sıcak",
    patterns: [/pete[kg]\w*.*(ustu|yarisi|yukarisi|yukari) (soguk|isinmiyor)/, /pete[kg]\w* hava/, /radyator\w*.*(ustu|yukarisi|yarisi) (soguk|isinmiyor)/],
    unless: [/sizint|damlat|hic isinmiyor|kombi (hata|calismiyor)/],
    summary: "Bu küçük bir iş; peteğin havasını kendin alabilirsin.",
    steps: [
      "Kombiyi kapat, peteğin yan üstündeki pürjör vidasını anahtarla hafifçe gevşet; altına bez tut.",
      "Tıslama bitip su gelince vidayı kapat.",
      "Kombi basıncını kontrol et; 1 barın altındaysa 1,5 bara tamamla.",
    ],
    avoid: ["Vidayı tamamen sökme.", "Sıcak suya çıplak elle dokunma."],
    callPro: "Petek hiç ısınmıyorsa, hava alınca yine soğuyorsa ya da vana dönmüyorsa tesisatçı gerekir.",
  },
  {
    id: "slow-drain",
    category: "plumbing",
    issue: "Lavabo ya da duş gideri yavaş akıyor",
    patterns: [/(lavabo|dus|gider|kuvet)\w*.*(yavas (akiyor|gidiyor|bosaliyor)|gec (akiyor|bosaliyor))/, /sac (birik|tikan)/],
    unless: [/hic akmiyor|tamamen tikan|tasiyor|geri geliyor|pis koku|kanalizasyon|pompa denedim|acilmadi|acilmiyor/],
    summary: "Yavaş akan gider çoğu zaman saç ve sabun kalıntısıdır; kendin açabilirsin.",
    steps: [
      "Gider süzgecini çıkarıp biriken saçı al; duşta plastik tırnaklı gider çubuğu işe yarar.",
      "Yarım bardak karbonat, üstüne bir bardak sirke dök; 15 dakika sonra sıcak su boşalt.",
      "Lavaboda sifonun (U boru) altına kova koyup elle sök, temizle, tak.",
    ],
    avoid: ["Farklı kimyasal açıcıları karıştırma.", "Metal tel ile emaye ya da seramiği çizme."],
    callPro: "Hiç akmıyorsa, birden fazla gider aynı anda tıkandıysa ya da pis koku varsa ana tıkanıklık olabilir; tesisatçı gerekir.",
  },
  {
    id: "door-squeak",
    category: "locksmith",
    issue: "Kapı gıcırdıyor ya da kilit zor dönüyor",
    patterns: [/kapi\w* (gicird|citird)/, /mentese\w* (ses|gicird)/, /kili[td]\w* (zor|sert) (donuyor|aciliyor)/, /anahtar zor (donuyor|giriyor)/],
    unless: [/kirildi|icerde kaldi|kapida kaldim|acilmiyor|disarida kaldim|hirsiz|zorlanmis/],
    summary: "Bu küçük bir iş; yağlama çoğu zaman yeter.",
    steps: [
      "Gıcırtı için menteşelere birkaç damla dikiş makinesi yağı ya da silikon sprey sık, kapıyı birkaç kez aç kapat.",
      "Kilit için anahtar deliğine yalnızca grafit toz ya da kilit spreyi kullan; anahtarı birkaç kez çevir.",
    ],
    avoid: ["Kilidin içine yemeklik yağ ya da WD-40 gibi yapışkan yağ sıkma; zamanla tutukluk yapar.", "Anahtarı zorlayıp kırma."],
    callPro: "Anahtar dönmüyorsa, dil geri gelmiyorsa ya da kapı kasaya sürtüyorsa çilingir ayarlasın.",
  },
  {
    id: "high-bill",
    category: "electric",
    issue: "Elektrik faturası yüksek geldi",
    patterns: [/(elektrik|su) fatura\w* ((cok|fazla|yuksek|kabarik) )+/, /fatura\w* ((cok|fazla|yuksek|kabarik) )+geldi/],
    unless: [/sigorta|kivilcim|koku|yanik|sayac don|kacak akim/],
    summary: "Önce basit kontroller: fatura yüksekliği çoğu zaman cihazlardan gelir, tesisattan değil.",
    steps: [
      "Faturadaki okuma dönemini ve tüketim (kWh) değerini önceki ayla karşılaştır.",
      "Tüm cihazları kapatıp sayaca bak; sayaç dönüyorsa kaçak ya da sayaç sorunu olabilir.",
      "Isıtıcı, termosifon ve klima gibi büyük tüketicilerin kullanım saatlerini not et.",
    ],
    avoid: ["Sayaca ya da pano içine müdahale etme."],
    callPro: "Her şey kapalıyken sayaç dönüyorsa elektrikçi kaçak akım ölçsün; sayaçtan şüphe varsa dağıtım şirketine itiraz et.",
  },
];

export function matchSmallJob(text: string): SmallJob | null {
  const folded = foldText(text).replace(/\s+/g, " ");
  if (!folded.trim()) return null;
  for (const job of smallJobs) {
    if (!job.patterns.some(pattern => pattern.test(folded))) continue;
    if (job.unless?.some(pattern => pattern.test(folded))) continue;
    return job;
  }
  return null;
}

/** Yapay zekâ yokken küçük iş cevabı: usta zorunlu değil, ama "olmazsa usta" yolu açık kalır. */
export function smallJobAnalysis(job: SmallJob): AssistantAnalysis {
  return {
    summary: `${job.summary} ${job.callPro}`,
    likelyIssue: job.issue,
    category: job.category,
    urgency: "low",
    confidence: 0.6,
    safeFirstSteps: job.steps.slice(0, 4),
    avoidDoing: job.avoid.slice(0, 3),
    professionalNeeded: false,
    emergencyMessage: null,
    followUpQuestions: ["Denedin de olmadı mı? O zaman usta bulayım."],
    providerSearchRecommended: true,
    riskLevel: "LOW",
    knowledgeRefs: [`small:${job.id}`],
  };
}

/** Modele verilen not: küçük işte gereksiz randevu önerme. */
export function smallJobPrompt(job: SmallJob | null) {
  if (!job) return "";
  return `<kucuk_is>Bu büyük olasılıkla küçük bir iş: ${job.issue}. Önce kullanıcıya şu adımları öner (usta zorunlu değil): ${job.steps.join(" ")} Usta ne zaman gerekir: ${job.callPro}</kucuk_is>`;
}
