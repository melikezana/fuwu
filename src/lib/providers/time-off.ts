import { foldTurkish } from "./fold";

/**
 * Ustanın cümlesindeki günleri bulur ("yarın", "cuma", "hafta sonu", "2 Ocak"). Günler İstanbul takvimine göre
 * YYYY-AA-GG olarak döner. Saat aralığı ("13-16", "öğleden sonra") yalnızca işaretlenir: takvim tam gün izin tutar.
 * Sunucu bu sonucu önizleme için kullanır; kayıt sırasında günler yeniden doğrulanır.
 */
export const TIME_OFF_MAX_DAYS = 7;
export const TIME_OFF_HORIZON_DAYS = 60;

const zone = "Europe/Istanbul";
const DAY = 24 * 60 * 60_000;
const months = ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"];
// Önce uzun adlar: "cumartesi" "cuma" ile, "pazartesi" "pazar" ile başlar.
const weekdays: [string, number][] = [["pazartesi", 1], ["cumartesi", 6], ["carsamba", 3], ["persembe", 4], ["sali", 2], ["cuma", 5], ["pazar", 0]];

export const dayKeyIstanbul = (time: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(time));
/** Gün anahtarının öğlen anı: gün kaydırma ve hafta günü hesabı saat farkından etkilenmez (Türkiye yıl boyu UTC+3). */
export const dayNoon = (key: string) => Date.parse(`${key}T12:00:00+03:00`);
export const shiftDay = (key: string, days: number) => dayKeyIstanbul(dayNoon(key) + days * DAY);
export const weekdayOf = (key: string) => new Date(dayNoon(key)).getUTCDay();
export const isDayKey = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(dayNoon(value)) && dayKeyIstanbul(dayNoon(value)) === value;
export const dayLabel = (key: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, day: "numeric", month: "long", weekday: "long" }).format(new Date(dayNoon(key)));
/** Kayıt için kabul edilen aralık: bugünden (İstanbul) en fazla 60 gün ileri. */
export const inTimeOffRange = (key: string, now: number) => { const diff = Math.round((dayNoon(key) - dayNoon(dayKeyIstanbul(now))) / DAY); return diff >= 0 && diff <= TIME_OFF_HORIZON_DAYS; };

export type ParsedDays = { days: string[]; partial: boolean };

export function parseDays(input: string, now: number): ParsedDays {
  const text = foldTurkish(input);
  const today = dayKeyIstanbul(now);
  const found = new Set<string>();
  const next = (weekday: number) => shiftDay(today, (weekday - weekdayOf(today) + 7) % 7);
  if (/\bbugun\w*/.test(text)) found.add(today);
  if (/\b(obur gun\w*|yarindan sonra\w*)\b/.test(text)) found.add(shiftDay(today, 2));
  else if (/\byarin\w*/.test(text)) found.add(shiftDay(today, 1));
  if (/\bhafta ?sonu\w*/.test(text)) { const saturday = next(6); found.add(saturday); found.add(shiftDay(saturday, 1)); }
  for (const word of text.split(" ")) {
    const hit = weekdays.find(([name]) => word.startsWith(name));
    // "pazarlık", "salıncak" gibi sözcükler gün sayılmaz: gün adından sonra yalnızca kısa ek gelebilir.
    if (hit && word.length - hit[0].length <= 5 && !/^(pazarl|salin|salim|cumal)/.test(word)) found.add(next(hit[1]));
  }
  for (const match of text.matchAll(new RegExp(`\\b(\\d{1,2}) (${months.join("|")})\\w*`, "g"))) {
    const day = Number(match[1]), month = months.indexOf(match[2]) + 1;
    const year = Number(today.slice(0, 4));
    for (const candidate of [year, year + 1]) {
      const key = `${candidate}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (isDayKey(key) && key >= today) { found.add(key); break; }
    }
  }
  const partial = /\b(ogleden (sonra|once)|oglene kadar|ogleye kadar|sabah\w*|aksam\w*|saat \d|\d{1,2}([:.]\d{2})? ?(-|ile|'?(den|dan|ten|tan)) ?\d{1,2})/.test(text);
  return { days: [...found].sort(), partial };
}
