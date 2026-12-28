/**
 * Fuwi kaynak kütüğü (MASTER PROMPT Faz 2).
 *
 * Her kaynak tek bir kayıttır: nereden geldiği, ne için kullanılabileceği (alan bilgisi / mühendislik / güvenlik /
 * gizlilik) ve inceleme durumu. Bilgi tabanındaki kayıtlar `sourceIds` ile buraya bağlanır.
 *
 * Kurallar:
 *  - Türkiye'deki operasyon ve acil durum kararları yalnızca Türk resmî kaynaklarına dayanır; yabancı standartlar
 *    tamamlayıcıdır ("supplementary") ve Türkiye'ye uyarlanmadan kullanıcıya aktarılmaz.
 *  - Mühendislik eğitimi kaynakları (Harvard, MIT, Renmin, Datawhale, DAIR) tesisat/elektrik bilgisi olarak ASLA
 *    kullanılmaz; yalnızca Fuwi'nin kendi tasarımına (prompt, RAG, değerlendirme) dayanaktır.
 *  - `review: "verified"` yalnızca içerik gerçekten açılıp okunduysa (tarih ile). Açılamayan ya da yalnızca başlığı
 *    bilinen kaynak "pending" kalır ve bilgi tabanında tek başına dayanak sayılmaz.
 *  - Güvenlik-kritik bilgi (gaz, elektrik, CO) için "verified" yetmez; `safetyCritical: true` olanlar yayına çıkmadan
 *    önce bir uzmanın onayını ister (docs/ai/AI_EXPERT_EVAL_REPORT.md ile aynı akış).
 *  - Telif: kaynaklar özetlenir, kopyalanmaz; erişim kısıtı/ödeme duvarı aşılmaz.
 */

export type SourceKind = "domain" | "engineering" | "safety" | "privacy" | "comparative";
export type SourceReview = "verified" | "pending" | "rejected";

export type RegisteredSource = {
  id: string;
  title: string;
  url: string;
  publisher: string;
  country: "TR" | "US" | "UK" | "EU" | "CN" | "GLOBAL";
  language: "tr" | "en" | "zh" | "multi";
  /** Belge sürümü ya da revizyonu; bilinmiyorsa null. */
  version: string | null;
  /** Yayın/güncelleme tarihi (ISO); bilinmiyorsa null. */
  published: string | null;
  /** Fuwi ekibinin kaynağı açıp okuduğu tarih (ISO); pending ise null. */
  retrieved: string | null;
  license: string;
  kind: SourceKind;
  review: SourceReview;
  /** Türkiye kararı için tek başına kullanılabilir mi? Yabancı kaynaklarda false. */
  authoritativeForTurkey: boolean;
  safetyCritical: boolean;
  /** Fuwi bu kaynağı ne için kullanır (kullanıcıya gösterilmez). */
  use: string;
};

export const sourceRegistry: RegisteredSource[] = [
  // ——— Türkiye: alan bilgisi ve meslek standartları ———
  {
    id: "tr-myk",
    title: "MYK — Ulusal Meslek Standartları ve Ulusal Yeterlilikler",
    url: "https://www.myk.gov.tr/",
    publisher: "Mesleki Yeterlilik Kurumu",
    country: "TR", language: "tr", version: null, published: null, retrieved: "2026-12-28",
    license: "Kamu kaynağı; özetlenir, kopyalanmaz",
    kind: "domain", review: "verified", authoritativeForTurkey: true, safetyCritical: false,
    use: "Usta mesleklerinin görev tanımı: hangi iş hangi ustaya; 'proOnly' sınırı.",
  },
  {
    id: "tr-myk-sihhi-tesisatci-3",
    title: "Sıhhi Tesisatçı (Seviye 3) Ulusal Meslek Standardı — 13UMS0308-3 Rev 01",
    url: "https://portal.myk.gov.tr/index.php?dl=Meslek_Standartlari%2F6606%2FSON_TASLAK_PDF_20230426_091040.pdf&fileName=13UMS0308-3+Rev+01+S%C4%B1hhi+Tesisat%C3%A7%C4%B1.pdf",
    publisher: "Mesleki Yeterlilik Kurumu",
    country: "TR", language: "tr", version: "Rev 01 (MYK kararı 2022/243)", published: "2023-04-16", retrieved: "2026-12-28",
    license: "Resmî Gazete 32165; kamu kaynağı",
    kind: "domain", review: "verified", authoritativeForTurkey: true, safetyCritical: false,
    use: "Tesisatçının yaptığı işler (boru, sızdırmazlık testi, armatür, su ısıtıcı montajı), İSG gerekleri; 'yalnızca usta' listesi.",
  },
  {
    id: "tr-elektrik-ic-tesisleri",
    title: "Elektrik İç Tesisleri Yönetmeliği",
    url: "https://www.mevzuat.gov.tr",
    publisher: "Enerji ve Tabii Kaynaklar Bakanlığı (Resmî Gazete)",
    country: "TR", language: "tr", version: null, published: null, retrieved: "2026-12-22",
    license: "Kamu mevzuatı",
    kind: "safety", review: "verified", authoritativeForTurkey: true, safetyCritical: true,
    use: "Pano, kaçak akım rölesi, topraklama; kullanıcının dokunmayacağı alanlar.",
  },
  // ——— Türkiye: gizlilik ———
  {
    id: "tr-kvkk",
    title: "KVKK — Kişisel Verileri Koruma Kurumu",
    url: "https://www.kvkk.gov.tr/",
    publisher: "KVKK",
    country: "TR", language: "tr", version: null, published: null, retrieved: null,
    license: "Kamu kaynağı",
    kind: "privacy", review: "pending", authoritativeForTurkey: true, safetyCritical: false,
    use: "Veri minimizasyonu, aydınlatma, saklama süreleri; Fuwi'nin konum/fotoğraf/mesaj işleme sınırları.",
  },
  {
    id: "tr-kvkk-yapay-zeka",
    title: "KVKK — Yapay Zekâ Alanında Kişisel Verilerin Korunmasına Dair Tavsiyeler (21 sayfa)",
    url: "https://www.kvkk.gov.tr/SharedFolderServer/CMSFiles/25a1162f-0e61-4a43-98d0-3e7d057ac31a.pdf",
    publisher: "KVKK",
    country: "TR", language: "tr", version: "KVKK Yayınları No: 76", published: "2025-04", retrieved: "2026-12-29",
    license: "Telifli (KVKK): bireysel kullanım dışında kopyalanamaz → yalnızca kendi sözcüklerimizle özet; PDF depoya konmaz",
    kind: "privacy", review: "verified", authoritativeForTurkey: true, safetyCritical: false,
    use: "Kurucu 29 Aralık 2026'da açtı, ekip okudu. FUWU eşlemesi docs/ai/KVKK_YAPAY_ZEKA_UYUM.md: tasarımdan itibaren veri koruma, asgari veri, amaç sınırı, aydınlatma ve onay, itiraz/insan müdahalesi, yalnızca otomatik karara maruz bırakmama, işlemeyi durdurma ve silme hakkı, özel nitelikli veride sıkı tedbir, yüksek riskte mahremiyet etki değerlendirmesi.",
  },
  // ——— Türkiye: acil numaralar ———
  {
    id: "tr-acil-numaralar",
    title: "Türkiye resmî acil çağrı numaraları: 112 (acil), 187 (doğal gaz), 110 (itfaiye), 155 (polis)",
    url: "https://www.icisleri.gov.tr/",
    publisher: "İçişleri Bakanlığı / dağıtım şirketleri",
    country: "TR", language: "tr", version: null, published: null, retrieved: "2026-12-22",
    license: "Kamu bilgisi",
    kind: "safety", review: "verified", authoritativeForTurkey: true, safetyCritical: true,
    use: "Acil durum kartlarındaki numaralar; başka numara yazılmaz.",
  },
  // ——— ABD ———
  {
    id: "us-epa-mold",
    title: "EPA — A Brief Guide to Mold, Moisture and Your Home",
    url: "https://www.epa.gov/mold/brief-guide-mold-moisture-and-your-home",
    publisher: "U.S. Environmental Protection Agency",
    country: "US", language: "en", version: null, published: "2026-02-18", retrieved: "2026-12-28",
    license: "ABD kamu kaynağı",
    kind: "domain", review: "verified", authoritativeForTurkey: false, safetyCritical: false,
    use: "Küf/nem: ~1 m² (10 ft²) üzeri alanda profesyonel; kaynağı 24–48 saatte kurut; küflü yüzeyi temizlemeden boyama; çamaşır suyunu amonyaklı temizleyiciyle karıştırma. Türkiye'ye uyarlanarak 'mold' kaydında kullanılır.",
  },
  {
    id: "us-harvard-llm-prompting",
    title: "Harvard — Large Language Models and Prompt Engineering: AI Fundamentals",
    url: "https://pll.harvard.edu/course/large-language-models-and-prompt-engineering-ai-fundamentals",
    publisher: "Harvard Professional & Lifelong Learning",
    country: "US", language: "en", version: null, published: null, retrieved: null,
    license: "Kurs sayfası; içerik ücretli olabilir, aşılmaz",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Yalnızca prompt tasarımı eğitimi; alan bilgisi değildir.",
  },
  {
    id: "us-harvard-cs50-ai",
    title: "Harvard CS50 — Artificial Intelligence notes",
    url: "https://cs50.harvard.edu/x/notes/ai/",
    publisher: "Harvard CS50",
    country: "US", language: "en", version: null, published: null, retrieved: null,
    license: "CC BY-NC-SA (CS50)",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Mühendislik eğitimi.",
  },
  // ——— Avrupa / Birleşik Krallık ———
  {
    id: "eu-mit-sloan-prompts",
    title: "MIT Sloan — Effective Prompts for AI",
    url: "https://mitsloanedtech.mit.edu/ai/basics/effective-prompts/",
    publisher: "MIT Sloan Teaching & Learning Technologies",
    country: "US", language: "en", version: null, published: null, retrieved: null,
    license: "Web sayfası",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Prompt yapısı (rol, bağlam, biçim).",
  },
  {
    id: "uk-hse-gas-faq",
    title: "UK HSE — Domestic gas safety FAQs",
    url: "https://www.hse.gov.uk/gas/domestic/faqs.htm",
    publisher: "Health and Safety Executive (UK)",
    country: "UK", language: "en", version: null, published: "2023-03-16", retrieved: "2026-12-28",
    license: "Open Government Licence",
    kind: "safety", review: "verified", authoritativeForTurkey: false, safetyCritical: true,
    use: "Tamamlayıcı: gaz kokusunda cihaza dokunma, pencere aç, sayaç vanasını kapat; CO belirtileri (sarı/turuncu alev, is lekesi, baş ağrısı, bulantı); gaz işini yalnızca yetkili yapar; yılda bir bakım. Türkiye uyarlaması: 187 ve yetkili servis.",
  },
  {
    id: "eu-esco",
    title: "European Commission — ESCO occupations and skills taxonomy",
    url: "https://esco.ec.europa.eu/",
    publisher: "European Commission",
    country: "EU", language: "multi", version: null, published: null, retrieved: null,
    license: "EUPL / ESCO terms",
    kind: "comparative", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Meslek adları ve beceri eşlemesi (TR kategorileri için karşılaştırma).",
  },
  // ——— Çin ———
  {
    id: "cn-samr-home-services-basic",
    title: "SAMR/SAC — Home services basic standard (standart kimliği 8B1827F24457BB19E05397BE0A0ACB4E)",
    url: "https://std.samr.gov.cn/hb/search/stdHBDetailed?id=8B1827F24457BB19E05397BE0A0ACB4E",
    publisher: "国家市场监督管理总局 / 国家标准化管理委员会",
    country: "CN", language: "zh", version: null, published: null, retrieved: null,
    license: "Platform kullanım şartları",
    kind: "comparative", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "28 Aralık 2026'da sayfa yalnızca platform iskeletini döndürdü (standart başlığı boş); içerik doğrulanamadı.",
  },
  {
    id: "cn-samr-hourly-cleaning",
    title: "SAMR/SAC — Hourly home cleaning services (standart kimliği 8B1827F211E6BB19E05397BE0A0ACB4E)",
    url: "https://std.samr.gov.cn/hb/search/stdHBDetailed?id=8B1827F211E6BB19E05397BE0A0ACB4E",
    publisher: "国家市场监督管理总局 / 国家标准化管理委员会",
    country: "CN", language: "zh", version: null, published: null, retrieved: null,
    license: "Platform kullanım şartları",
    kind: "comparative", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Saatlik temizlik hizmet kalitesi karşılaştırması; doğrulanmadı.",
  },
  {
    id: "cn-renmin-ai-curriculum",
    title: "Renmin University — AI research curriculum (2024-09)",
    url: "https://jiaowu.ruc.edu.cn/docs/2024-09/a986e096f57c45eb9e377ae389439f03.pdf",
    publisher: "Renmin University of China",
    country: "CN", language: "zh", version: null, published: "2024-09", retrieved: null,
    license: "Üniversite belgesi",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "LLM/retrieval mühendisliği eğitimi.",
  },
  {
    id: "cn-qwen3-embedding",
    title: "Qwen3 Embedding (GitHub)",
    url: "https://github.com/QwenLM/Qwen3-Embedding",
    publisher: "Alibaba Qwen",
    country: "CN", language: "multi", version: null, published: null, retrieved: null,
    license: "Apache-2.0 (depo lisansı doğrulanmalı)",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Çok dilli gömme/yeniden sıralama adayı; RAG kararı verilirse Türkçe sorgularla karşılaştırılır (docs/adr/ADR-001).",
  },
  {
    id: "cn-datawhale-llm-cookbook",
    title: "Datawhale — LLM Cookbook",
    url: "https://github.com/datawhalechina/llm-cookbook",
    publisher: "Datawhale",
    country: "CN", language: "zh", version: null, published: null, retrieved: null,
    license: "Depo lisansı doğrulanmalı",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "RAG uygulama örnekleri.",
  },
  // ——— Küresel mühendislik ———
  {
    id: "gl-supabase-semantic-search",
    title: "Supabase — Semantic search (pgvector)",
    url: "https://supabase.com/docs/guides/ai/semantic-search",
    publisher: "Supabase",
    country: "GLOBAL", language: "en", version: null, published: null, retrieved: null,
    license: "Dokümantasyon",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "RAG kararı verilirse pgvector şeması ve eşleşme fonksiyonu.",
  },
  {
    id: "gl-ragas",
    title: "Ragas — RAG değerlendirme çerçevesi",
    url: "https://github.com/vibrantlabsai/ragas",
    publisher: "Vibrant Labs",
    country: "GLOBAL", language: "en", version: null, published: null, retrieved: null,
    license: "Apache-2.0 (doğrulanmalı)",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Retrieval uygunluğu / kaynak doğruluğu ölçümü; RAG yoksa uygulanmaz.",
  },
  {
    id: "gl-owasp-llm01",
    title: "OWASP GenAI — LLM01:2025 Prompt Injection",
    url: "https://genai.owasp.org/llmrisk/llm01-prompt-injection/",
    publisher: "OWASP Gen AI Security Project",
    country: "GLOBAL", language: "en", version: "2025", published: "2025-04-17", retrieved: "2026-12-28",
    license: "CC BY-SA 4.0",
    kind: "engineering", review: "verified", authoritativeForTurkey: false, safetyCritical: false,
    use: "Doğrudan/dolaylı enjeksiyon; sabit JSON çıktısı + kodla doğrulama, girdi/çıktı filtresi, en az yetki, yüksek riskli eylemde insan onayı. Fuwi'de: guardrails.ts, assistant-schema.ts, eval 'injection' dalı.",
  },
  {
    id: "gl-dair-prompting-guide",
    title: "DAIR.AI — Prompt Engineering Guide",
    url: "https://github.com/dair-ai/Prompt-Engineering-Guide",
    publisher: "DAIR.AI",
    country: "GLOBAL", language: "multi", version: null, published: null, retrieved: null,
    license: "MIT (doğrulanmalı)",
    kind: "engineering", review: "pending", authoritativeForTurkey: false, safetyCritical: false,
    use: "Prompt kalıpları (few-shot, yapılandırılmış çıktı).",
  },
  // ——— FUWU içi derlemeler (mevcut bilgi tabanının dayandığı saha notları) ———
  {
    id: "fuwu-saha-derlemesi",
    title: "FUWU uzman derlemesi — İstanbul tesisatçı, elektrikçi, klima/beyaz eşya, temizlik, boyacı, çilingir, nakliye, tadilat saha notları",
    url: "https://github.com/melikezana/fuwu/tree/main/src/lib/ai/knowledge",
    publisher: "FUWU",
    country: "TR", language: "tr", version: "2026-12-22", published: "2026-12-22", retrieved: "2026-12-22",
    license: "FUWU iç kaynağı",
    kind: "domain", review: "pending", authoritativeForTurkey: true, safetyCritical: false,
    use: "Belirti → olası neden → ayrım → soru → güvenli kontrol → yalnızca usta. Uzman onayı bekliyor (status: needs_expert_review).",
  },
];

export const sourceById = new Map(sourceRegistry.map(s => [s.id, s]));

/** Türkiye operasyon kararında tek başına dayanak olabilecek, doğrulanmış kaynaklar. */
export function authoritativeSources(): RegisteredSource[] {
  return sourceRegistry.filter(s => s.review === "verified" && s.authoritativeForTurkey);
}

/** Bilgi tabanı kaydının dayandığı kaynaklar; yabancı kaynak varsa en az bir TR kaynağı da olmalı (testle korunur). */
export function sourcesFor(ids: string[] | undefined): RegisteredSource[] {
  return (ids ?? []).map(id => sourceById.get(id)).filter((s): s is RegisteredSource => Boolean(s));
}
