import * as Crypto from "expo-crypto";

// Para kuruş (minor) cinsinden tutulur; ondalık hesap yapılmaz.
export function money(minor: number | null | undefined): string {
  if (minor == null || !Number.isFinite(minor)) return "—";
  const lira = Math.floor(minor / 100);
  const kurus = Math.abs(minor % 100);
  const whole = String(lira).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return kurus ? `${whole},${String(kurus).padStart(2, "0")} ₺` : `${whole} ₺`;
}

/** Web ile aynı yuvarlama: hizmet bedeli + müşteri payı (baz puan, 100 = %1). */
export function customerPrice(serviceMinor: number, customerBps = 0): number {
  if (!Number.isSafeInteger(serviceMinor) || serviceMinor <= 0 || !Number.isInteger(customerBps) || customerBps < 0 || customerBps > 10000) return serviceMinor;
  return serviceMinor + Math.floor((serviceMinor * customerBps + 5000) / 10000);
}

export function duration(minutes: number): string {
  if (minutes < 60) return `~${minutes} dk`;
  const h = minutes / 60;
  return Number.isInteger(h) ? `~${h} sa` : `~${String(Math.round(h * 10) / 10).replace(".", ",")} sa`;
}

// Türkiye 2016'dan beri yıl boyu UTC+3; tarih/saat Intl'e bağlı kalmadan hesaplanır (iOS ve Android'de aynı sonuç).
const OFFSET = 3 * 60 * 60 * 1000;
const DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const local = (d: Date) => new Date(d.getTime() + OFFSET);
const pad = (n: number) => String(n).padStart(2, "0");

/** İstanbul saatine göre YYYY-MM-DD. */
export function istanbulDay(date = new Date()): string {
  return local(date).toISOString().slice(0, 10);
}

export function addDays(day: string, offset: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export function dayLabel(day: string, today = istanbulDay()): { top: string; num: string; month: string } {
  const d = new Date(`${day}T12:00:00Z`);
  const top = day === today ? "Bugün" : day === addDays(today, 1) ? "Yarın" : DAYS[d.getUTCDay()];
  return { top, num: String(d.getUTCDate()), month: MONTHS[d.getUTCMonth()].slice(0, 3) };
}

export function clock(iso: string): string {
  const d = local(new Date(iso));
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function slotRange(slot: { starts_at: string; ends_at: string }): string {
  return `${clock(slot.starts_at)}–${clock(slot.ends_at)}`;
}

export function appointment(iso: string): string {
  const d = local(new Date(iso));
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${clock(iso)}`;
}

export function encodeBasket(lines: { id: string; quantity: number }[]): string {
  return lines
    .filter((l) => /^[0-9a-f-]{36}$/i.test(l.id) && Number.isInteger(l.quantity) && l.quantity >= 1 && l.quantity <= 20)
    .map((l) => `${l.id.toLowerCase()}:${l.quantity}`)
    .sort()
    .join(",");
}

export function uuid(): string {
  return Crypto.randomUUID();
}
