// "Yarın akşam", "bugün saat 5'te", "hemen" gibi zaman tercihlerini (TR, EN, AR, RU) usta saati aramasına çevirir.
// Kural tabanlıdır, yapay zekâya bağlı değildir. Bulunamazsa null: Fuwi en yakın boş saati önerir.

export type DayPart = "morning" | "noon" | "afternoon" | "evening";
export type TimePreference = { dayOffset: 0 | 1 | 2 | null; part: DayPart | null; hour: number | null; asap: boolean };
export type TimeWindow = { days: number[]; fromHour: number; toHour: number };

const PARTS: Record<DayPart, [number, number]> = { morning: [8, 12], noon: [11, 14], afternoon: [12, 17], evening: [17, 22] };

const lower = (text: string) => text.toLocaleLowerCase("tr").normalize("NFC");

const DAY_PATTERNS: [RegExp, 0 | 1 | 2][] = [
  [/(öbür gün|obur gun|yarından sonra|yarindan sonra|day after tomorrow|послезавтра|بعد غد)/, 2],
  [/(yarın|yarin|tomorrow|завтра|غدا|غدًا|بكرة|بكره)/, 1],
  [/(bugün|bugun|bu akşam|bu aksam|bu sabah|today|tonight|this (morning|afternoon|evening)|сегодня|اليوم|الليلة)/, 0],
];

const PART_PATTERNS: [RegExp, DayPart][] = [
  [/(öğleden sonra|ogleden sonra|afternoon|после обеда|днём|днем|بعد الظهر|العصر)/, "afternoon"],
  [/(akşam|aksam|evening|tonight|вечер|المساء|مساء|الليلة)/, "evening"],
  [/(sabah|morning|утр|الصباح|صباح)/, "morning"],
  [/(öğle|ogle|noon|midday|полдень|الظهر)/, "noon"],
];

const ASAP = /(hemen|şimdi|simdi|acil|en kısa|en kisa|bir an önce|asap|right now|\bnow\b|urgent|as soon as|сейчас|срочно|немедленно|الآن|حالا|فورا|فورًا|مستعجل|بسرعة)/;

/** "saat 5", "17:00", "5'te", "at 5pm", "в 17", "الساعة 5". 1–7 arası saat öğleden sonra sayılır (iş saati). */
function hourOf(text: string): number | null {
  const match = text.match(/(?:saat|\bat|в|الساعة)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(pm|am)?/) ?? text.match(/\b(\d{1,2})[:.](\d{2})\b/) ?? text.match(/\b(\d{1,2})\s*(pm|am)\b/) ?? text.match(/\b(\d{1,2})['’]?(?:te|ta|de|da)\b/);
  if (!match) return null;
  let hour = Number(match[1]);
  const meridiem = match.find(part => part === "pm" || part === "am");
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (!meridiem && hour >= 1 && hour <= 7) hour += 12;
  return hour >= 7 && hour <= 22 ? hour : null;
}

export function parseTimePreference(text: string): TimePreference | null {
  const value = lower(text);
  const dayOffset = DAY_PATTERNS.find(([pattern]) => pattern.test(value))?.[1] ?? null;
  const part = PART_PATTERNS.find(([pattern]) => pattern.test(value))?.[1] ?? null;
  const hour = hourOf(value);
  const asap = ASAP.test(value);
  if (dayOffset == null && !part && hour == null && !asap) return null;
  return { dayOffset, part, hour, asap };
}

/** En son söylenen tercih geçerlidir: önce son mesaj, sonra önceki kullanıcı mesajları (yeniden eskiye). */
export function latestTimePreference(messages: string[]): TimePreference | null {
  for (let index = messages.length - 1; index >= 0; index--) {
    const preference = parseTimePreference(messages[index]);
    if (preference) return preference;
  }
  return null;
}

/** Saat araması için gün ve saat aralığı. "Hemen" ve tercih yoksa en yakın saat (null). */
export function timeWindow(preference: TimePreference | null): TimeWindow | null {
  if (!preference || (preference.asap && preference.dayOffset == null && preference.part == null && preference.hour == null)) return null;
  const days = preference.dayOffset == null ? [0, 1, 2] : [preference.dayOffset];
  if (preference.hour != null) return { days, fromHour: preference.hour, toHour: Math.min(23, preference.hour + 2) };
  if (preference.part) return { days, fromHour: PARTS[preference.part][0], toHour: PARTS[preference.part][1] };
  return { days, fromHour: 0, toHour: 24 };
}

/** Saat, İstanbul saatine göre aralıkta mı (bitiş hariç). */
export function inWindow(iso: string, window: TimeWindow, dayOffsetOf: (iso: string) => number) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }).format(new Date(iso)));
  return window.days.includes(dayOffsetOf(iso)) && hour >= window.fromHour && hour < window.toHour;
}
