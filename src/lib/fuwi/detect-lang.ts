import type { FuwiLocale } from "@/lib/ai/locale";

/**
 * Kısa mesajın dilini kaba ama hızlı tahmin eder (ağ çağrısı yok): Arap ve Kiril harfleri kesin,
 * Türkçe ve İngilizce sık kelimelerle ayrılır. Emin olunamazsa null döner ve "Çevir" düğmesi gösterilmez.
 */
export function detectLang(text: string): FuwiLocale | null {
  if (/[؀-ۿ]/.test(text)) return "ar";
  if (/[Ѐ-ӿ]/.test(text)) return "ru";
  // Türkçe harfler özgün metinde aranır: tr-TR küçültmesi İngilizce "I"yı "ı" yapıp yanlış Türkçe derdi.
  const lower = text.toLowerCase();
  if (/[çğışöüÇĞİŞÖÜ]/.test(text) || /(^|\s)(ve|bir|bu|için|geliyorum|geldim|tamam|merhaba|kapı|kapıdayım|usta|teşekkürler|evet|hayır|lütfen|yarın|bugün|saat|dakika|abi|abla)(\s|[.,!?]|$)/.test(lower)) return "tr";
  if (/(^|\s)(the|and|is|are|please|thanks|thank|hello|hi|door|when|where|i'm|i am|coming|today|tomorrow|yes|no|minutes|here)(\s|[.,!?]|$)/.test(lower)) return "en";
  return null;
}

export const translateLabel: Record<FuwiLocale, string> = { tr: "Türkçeye çevir", en: "Translate", ar: "ترجمة", ru: "Перевести" };
