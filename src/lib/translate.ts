import { api } from "./api";
import type { FuwiLang as Lang } from "./lang";

/** Kısa mesajın dilini kaba tahmin (web ile aynı kural): Arap/Kiril harfi kesin, Türkçe/İngilizce sık kelimelerle. */
export function detectLang(text: string): Lang | null {
  if (/[؀-ۿ]/.test(text)) return "ar";
  if (/[Ѐ-ӿ]/.test(text)) return "ru";
  const lower = text.toLowerCase();
  if (/[çğışöüÇĞİŞÖÜ]/.test(text) || /(^|\s)(ve|bir|bu|için|geliyorum|geldim|tamam|merhaba|kapı|usta|teşekkürler|evet|hayır|lütfen|yarın|bugün|saat|dakika|abi|abla)(\s|[.,!?]|$)/.test(lower)) return "tr";
  if (/(^|\s)(the|and|is|are|please|thanks|thank|hello|hi|door|when|where|i'm|i am|coming|today|tomorrow|yes|no|minutes|here)(\s|[.,!?]|$)/.test(lower)) return "en";
  return null;
}

export const translateLabel: Record<Lang, string> = { tr: "Türkçeye çevir", en: "Translate", ar: "ترجمة", ru: "Перевести" };

/** Sipariş mesajını okuyanın diline çevirir (Fuwi). Yapay zekâ kapalıysa sunucu nedenini söyler. */
export async function translateMessage(orderId: string, messageId: string, target: Lang): Promise<string> {
  const r = await api<{ translations: Record<string, string> }>(`/api/commerce/orders/${orderId}/messages/translate`, { method: "POST", auth: true, body: { ids: [messageId], target } });
  const text = r.translations?.[messageId];
  if (!text) throw new Error("Çeviri şu anda yapılamıyor.");
  return text;
}
