/**
 * Yorum analizi — kural tabanlı Türkçe duygu/tema/işaret katmanı. Model yokken de çalışır; model varken
 * aynı şema modelden doldurulabilir (bkz. docs/ai/AI_ARCHITECTURE.md). Urban Company'nin "müşteri takdiri"
 * NLP çalışmasındaki gibi amaç: iyi ustayı görünür kılmak ve sorunlu yorumu insana düşürmek; otomatik ceza yok.
 *
 * Çıktı metin içermez (yalnızca etiketler); admin paneli metni ayrıca, yalnızca adminin okuyabildiği RPC ile alır.
 */
export type ReviewSentiment = "positive" | "neutral" | "negative";
export type ReviewTheme = "punctuality" | "cleanliness" | "price" | "communication" | "quality" | "safety";
export type ReviewFlag = "contact_sharing" | "profanity" | "threat" | "rating_text_mismatch" | "off_platform" | "too_short";

export type ReviewAnalysis = {
  sentiment: ReviewSentiment;
  score: number; // -1..1
  themes: ReviewTheme[];
  praise: boolean; // ustaya "takdir" rozeti adayı
  flags: ReviewFlag[];
  needsHumanReview: boolean;
};

const fold = (value: string) => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");

const POSITIVE = [/\b(cok )?(iyi|guzel|harika|mukemmel|super|tesekkur|memnun|basarili|titiz|temiz calisti|zamaninda|dakik|ilgili|kibar|nazik|profesyonel|tavsiye ederim|tekrar cagir|isini biliyor|hizli|cozdu|hallett)/];
const NEGATIVE = [/\b(kotu|berbat|rezalet|memnun degil|gelmedi|gec geldi|geciktir|kaba|saygisiz|pahali|fazla para|kazik|bozdu|eksik|yarim birak|cozemedi|yapamadi|pis birak|dagin|kirli birak|tekrar aradim|ulasamadim|cevap vermedi|dolandir|sahtekar)/];
const THEMES: Array<[RegExp, ReviewTheme]> = [
  [/zaman|dakik|gec (geldi|kaldi)|saatinde|randevu|bekle/, "punctuality"],
  [/temiz|pis|kirli|dagin|toz|toplad/, "cleanliness"],
  [/fiyat|para|ucret|pahali|ucuz|kazik|indirim|fatura/, "price"],
  [/iletisim|telefon|ulas|cevap|kibar|kaba|saygi|anlat|dinle/, "communication"],
  [/kalite|iscilik|duzgun|bozdu|cozdu|cozemedi|yapamadi|eksik|saglam|titiz|isini bil/, "quality"],
  [/guven|tehlike|kivilcim|gaz|sigorta|kaza|hasar|zarar/, "safety"],
];
const CONTACT = /(\+?9?0?\s?5\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2})|(whatsapp|wp'den|instagram|@[a-z0-9_.]{3,}|telegram)/;
const OFF_PLATFORM = /(disaridan|platform disi|direkt (ara|anlas)|aramizda hallet|uygulamasiz|nakit anlas)/;
const PROFANITY = /\b(amk|aq|orospu|pic|sikt|yavsak|serefsiz|gerizekali|salak|aptal|mal herif)\b/;
const THREAT = /(dava ac|sikayet edecegim|polis|savci|mahkeme|peşini birakmam|pesini birakmam|dovecegim|gorusuruz sen)/;

export function analyzeReview(input: { rating: number; comment: string | null | undefined }): ReviewAnalysis {
  const text = fold(input.comment ?? "").replace(/\s+/g, " ").trim();
  const rating = Math.max(1, Math.min(5, Math.round(input.rating || 3)));
  const pos = POSITIVE.reduce((sum, p) => sum + (text.match(new RegExp(p.source, "g"))?.length ?? 0), 0);
  const neg = NEGATIVE.reduce((sum, p) => sum + (text.match(new RegExp(p.source, "g"))?.length ?? 0), 0);
  const lexical = pos + neg ? (pos - neg) / (pos + neg) : 0;
  const ratingScore = (rating - 3) / 2;
  const score = text ? Math.max(-1, Math.min(1, lexical * 0.6 + ratingScore * 0.4)) : ratingScore;
  const sentiment: ReviewSentiment = score > 0.2 ? "positive" : score < -0.2 ? "negative" : "neutral";
  const themes = THEMES.filter(([pattern]) => pattern.test(text)).map(([, theme]) => theme);
  const flags: ReviewFlag[] = [];
  if (CONTACT.test(text)) flags.push("contact_sharing");
  if (OFF_PLATFORM.test(text)) flags.push("off_platform");
  if (PROFANITY.test(text)) flags.push("profanity");
  if (THREAT.test(text)) flags.push("threat");
  if ((rating >= 4 && neg > pos && neg >= 2) || (rating <= 2 && pos > neg && pos >= 2)) flags.push("rating_text_mismatch");
  if (text && text.length < 4) flags.push("too_short");
  const praise = rating >= 4 && sentiment === "positive" && pos >= 2 && flags.length === 0;
  const needsHumanReview = flags.some(f => f !== "too_short") || (rating <= 2 && themes.includes("safety"));
  return { sentiment, score: Number(score.toFixed(2)), themes, praise, flags, needsHumanReview };
}

export const themeLabel: Record<ReviewTheme, string> = { punctuality: "Zamanlama", cleanliness: "Temizlik", price: "Fiyat", communication: "İletişim", quality: "İşçilik", safety: "Güvenlik" };
export const flagLabel: Record<ReviewFlag, string> = {
  contact_sharing: "İletişim bilgisi paylaşımı", profanity: "Hakaret", threat: "Tehdit", rating_text_mismatch: "Puan ile metin uyuşmuyor", off_platform: "Platform dışı anlaşma", too_short: "Çok kısa",
};

export function summarizeReviews(items: Array<{ rating: number; comment: string | null }>) {
  const analyses = items.map(analyzeReview);
  const themeCounts = analyses.flatMap(a => a.themes).reduce<Record<string, number>>((acc, t) => ({ ...acc, [t]: (acc[t] ?? 0) + 1 }), {});
  return {
    total: analyses.length,
    positive: analyses.filter(a => a.sentiment === "positive").length,
    negative: analyses.filter(a => a.sentiment === "negative").length,
    praise: analyses.filter(a => a.praise).length,
    needsHumanReview: analyses.filter(a => a.needsHumanReview).length,
    themes: Object.entries(themeCounts).map(([theme, count]) => ({ theme: theme as ReviewTheme, count })).sort((a, b) => b.count - a.count),
  };
}
