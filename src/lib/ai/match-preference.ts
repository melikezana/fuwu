/**
 * Müşterinin usta seçimi tercihleri: "ucuz olsun", "en iyi puanlı gelsin", "en yakın", "hemen", "bütçem 1500".
 * Kural tabanlıdır (TR/EN); yapay zekâya bağlı değildir. Eşleştirme puanlamasında ağırlığı kaydırır ve bütçe
 * üstündeki paketleri geri sıraya atar. Uydurma fiyat ya da usta üretmez: yalnızca sıralamayı etkiler.
 */
export type MatchPriority = "price" | "rating" | "distance" | "soon";
export type MatchPreference = { priority: MatchPriority | null; maxPriceMinor: number | null };

const fold = (value: string) => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");

const PRIORITY: Array<[RegExp, MatchPriority]> = [
  [/(en )?(ucuz|hesapli|ekonomik|uygun fiyat|dusuk fiyat|cheap|cheapest|budget|pahali olmasin|fazla para|butce)/, "price"],
  [/(en (iyi|yuksek) puan|puani yuksek|en iyi usta|en guvenilir|en tecrubeli|iyi yorum|best rated|top rated|highest rated|most reviewed)/, "rating"],
  [/(en yakin|yakinimda|yakin olsun|yakindan|nearest|closest|near me)/, "distance"],
  [/(hemen|acil|bugun|simdi|en erken|en kisa surede|bir an once|asap|right now|today|soonest|earliest)/, "soon"],
];

/** "bütçem 1500", "1500 tl", "en fazla 2.000 lira", "max 1500₺" → kuruş. 100 TL altı ve 100.000 TL üstü değerler yok sayılır. */
export function parseMaxPrice(text: string): number | null {
  const value = fold(text).replace(/\./g, "");
  const match = value.match(/(?:butce\w*|en fazla|en cok|max(?:imum)?|azami|up to|under|budget)\D{0,12}(\d{3,6})/) ?? value.match(/(\d{3,6})\s*(?:tl|lira|₺|try)\b/);
  if (!match) return null;
  const lira = Number(match[1]);
  if (!Number.isFinite(lira) || lira < 100 || lira > 100_000) return null;
  return lira * 100;
}

export function parseMatchPreference(text: string): MatchPreference {
  const value = fold(text);
  const priority = PRIORITY.find(([pattern]) => pattern.test(value))?.[1] ?? null;
  const maxPriceMinor = parseMaxPrice(text);
  return { priority: maxPriceMinor && !priority ? "price" : priority, maxPriceMinor };
}

/** Son mesajlardan en güncel tercih (yeni mesaj eskisini ezer; bütçe ayrıca taşınır). */
export function latestMatchPreference(messages: string[]): MatchPreference {
  let priority: MatchPriority | null = null;
  let maxPriceMinor: number | null = null;
  for (const message of messages) {
    const found = parseMatchPreference(message);
    if (found.priority) priority = found.priority;
    if (found.maxPriceMinor) maxPriceMinor = found.maxPriceMinor;
  }
  return { priority, maxPriceMinor };
}

export const priorityLabel: Record<MatchPriority, string> = { price: "En uygun fiyat", rating: "En yüksek puan", distance: "En yakın", soon: "En erken" };
