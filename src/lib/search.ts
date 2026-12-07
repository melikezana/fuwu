import type { Catalog } from "./catalog";
import type { Service } from "./types";

// Arama: hizmet adı, açıklama ve kategoriyle birlikte günlük dildeki sorun ifadeleri ("su kaçağı", "priz yandı").
export const fold = (s: string) => s.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");

/** Sorun ifadesi → kategori. Kökler bilinçli kısa: "sizdir" sızdırıyor/sızdırma, "tikan" tıkandı/tıkanıklık. */
export const problemWords: { slugs: string[]; words: string[]; label: string; firstStep: string }[] = [
  { slugs: ["tesisat"], label: "tesisat", words: ["su", "musluk", "lavabo", "sizinti", "sizdir", "kacak", "damla", "tikan", "gider", "batarya", "klozet", "sifon", "rezervuar", "banyo", "dus", "tesisat", "boru", "vana"], firstStep: "Suyu lavabo altındaki ara musluktan ya da ana vanadan kapat, altına kova koy." },
  { slugs: ["elektrik-hizmeti", "elektrik"], label: "elektrik", words: ["priz", "sigorta", "elektrik", "kablo", "lamba", "avize", "kivilcim", "sartel", "aydinlatma", "duy", "kacak akim", "yandi", "atti"], firstStep: "İlgili sigortayı indir; ıslak elle ve çıplak kabloya dokunma." },
  { slugs: ["temizlik", "ev-temizligi"], label: "temizlik", words: ["temizlik", "temizle", "kir", "toz", "cam silme", "utu", "ev temizligi", "derin temizlik"], firstStep: "Temizlenecek odaları ve öncelikli alanları not et; usta geldiğinde göster." },
  { slugs: ["boya-badana"], label: "boya", words: ["boya", "badana", "duvar", "tavan", "macun", "rutubet", "kuf"], firstStep: "Boyanacak alanın yaklaşık metrekaresini ve rengini not et." },
  { slugs: ["mobilya-montaj"], label: "montaj", words: ["montaj", "mobilya", "dolap", "kurulum", "tv", "askı", "aski", "raf", "kurmak", "ikea", "baza", "yatak"], firstStep: "Parçaları ve vida torbasını bir arada tut, kurulacak yeri boşalt." },
  { slugs: ["klima-beyaz-esya", "klima"], label: "klima ve beyaz eşya", words: ["klima", "sogut", "isit", "beyaz esya", "buzdolabi", "camasir", "bulasik", "firin", "kombi", "petek"], firstStep: "Cihazı fişten çek; hata kodu yanıyorsa fotoğrafını çek." },
  { slugs: ["cilingir"], label: "çilingir", words: ["kilit", "anahtar", "kapida kaldim", "kapi acil", "cilingir", "kapi kilit", "kapi acma"], firstStep: "Kapının ve kilidin fotoğrafını çek; kimliğini yanında bulundur." },
  { slugs: ["nakliye-yardimi", "nakliye"], label: "nakliye", words: ["tasin", "nakliye", "esya tasi", "koli", "tasima", "evden eve"], firstStep: "Taşınacak eşyaların listesini çıkar, kat ve asansör bilgisini not et." },
  { slugs: ["hali-yikama"], label: "halı yıkama", words: ["hali", "kilim"], firstStep: "Halıların yaklaşık ölçülerini not et." },
  { slugs: ["bahce-bakimi", "havuz-bakimi", "havuz-bahce-bakimi"], label: "bahçe ve havuz", words: ["bahce", "cim", "agac", "budama", "havuz"], firstStep: "Alanın fotoğrafını çek; ulaşım ve su bağlantısını not et." },
  { slugs: ["ev-tadilati"], label: "tadilat", words: ["tadilat", "fayans", "alci", "seramik", "parke", "tamirat"], firstStep: "Yapılacak işin fotoğraflarını çek ve ölçüleri not et." },
];

export function matchProblem(query: string) {
  const q = ` ${fold(query)} `;
  return problemWords.filter((p) => p.words.some((w) => q.includes(w.length <= 3 ? ` ${w} ` : w)));
}

/** Puanlı arama: ad ve açıklamada geçen kelimeler + günlük dildeki sorunun kategorisi. */
export function smartSearch(catalog: Catalog, query: string): Service[] {
  const q = fold(query.trim());
  if (!q) return [];
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  const problemSlugs = new Set(matchProblem(query).flatMap((p) => p.slugs));
  const scored = catalog.services.map((s) => {
    const cat = catalog.categories.find((c) => c.id === s.category_id);
    const text = fold(`${s.name} ${s.description} ${cat?.name ?? ""}`);
    let score = text.includes(q) ? 5 : 0;
    for (const t of tokens) if (text.includes(t)) score += 2;
    if (cat && problemSlugs.has(cat.slug)) score += 3;
    return { s, score };
  });
  return scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score).map((x) => x.s);
}
