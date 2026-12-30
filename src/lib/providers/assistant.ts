import { isOrderOverdue, serviceActiveStatuses } from "@/lib/commerce/order-state";
import { money } from "@/lib/commerce/display";
import type { SecretaryOrder, SecretaryThread } from "./secretary";
import { foldTurkish } from "./fold";
import { TIME_OFF_MAX_DAYS, dayKeyIstanbul, dayLabel, inTimeOffRange, parseDays, weekdayOf } from "./time-off";

export { foldTurkish };

/**
 * "Fuwi'ye sor": usta kendi cümlesiyle sorar, Fuwi ustanın kendi FUWU kayıtlarından cevap verir.
 * Niyet kural tabanlı çözülür (model yok); cevap yalnızca verilen kayıtlardan kurulur, kayıt yoksa bunu söyler.
 * Hiçbir araç veri yazmaz: takvim, teklif ve ekip ataması isteyen cümleler ilgili ekrana yönlendirilir.
 */
export type ProviderQuestion =
  | { tool: "schedule"; day: "today" | "tomorrow" | "all"; district: string | null }
  | { tool: "overdue" }
  | { tool: "earnings_month" }
  | { tool: "cancelled" }
  | { tool: "messages" }
  | { tool: "free_hours"; day: string }
  | { tool: "time_off"; days: string[]; partial: boolean }
  | { tool: "handoff"; topic: "quote" | "crew" }
  | { tool: "unknown" };

export type AssistantOrder = SecretaryOrder;
export type CompletedOrder = { provider_gross_minor: number; commission_minor: number };
export type CancelledOrder = { id: string; service_name: string; starts_at: string };
export type WorkingHours = { weekday: number; starts_at: string; ends_at: string };
export type AssistantData = { now: number; orders?: AssistantOrder[]; completed?: CompletedOrder[]; cancelled?: CancelledOrder[]; threads?: SecretaryThread[]; hours?: WorkingHours[]; daysOff?: string[] };
/** Onay bekleyen işlem taslağı. Fuwi kaydetmez; usta onaylarsa ayrı uç günleri yeniden doğrulayıp kaydeder. */
export type AssistantDraft = { action: "time_off"; days: string[]; confirmLabel: string };
export type AssistantAnswer = { text: string; items: { text: string; href: string }[]; link: { href: string; label: string } | null; draft?: AssistantDraft };

export const ASSISTANT_MAX_CHARS = 300;
export const ASSISTANT_MAX_ITEMS = 8;
export const assistantExamples = ["Bugün kaç işim var?", "Yarın hangi saatlerde boşum?", "Bu ay ne kadar kazandım?", "Cuma izinliyim"];

const zone = "Europe/Istanbul";
const DAY = 24 * 60 * 60_000;
const dayKey = (time: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(time));
const clock = (value: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const dayAndClock = (value: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const label = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);

/** İstanbul saatine göre içinde bulunulan ayın başlangıcı (UTC anı). Türkiye yıl boyu UTC+3'tür. */
export function monthStartIstanbul(now: number) {
  const [year, month] = dayKey(now).split("-");
  return Date.parse(`${year}-${month}-01T00:00:00+03:00`);
}

export function detectProviderQuestion(input: string, now: number = Date.now()): ProviderQuestion {
  const text = foldTurkish(input.slice(0, ASSISTANT_MAX_CHARS));
  if (!text) return { tool: "unknown" };
  // Değişiklik isteyen cümleler önce yakalanır. Teklif ve ekip ataması ekrana yönlendirilir; izin günü taslak olur.
  if (/\b(cirag|ciragi|kalfa|ekib|ekipten)\w*/.test(text) && /\b(ata|gonder|yolla|ver|planla)\w*/.test(text)) return { tool: "handoff", topic: "crew" };
  if (/\bteklif\w*/.test(text)) return { tool: "handoff", topic: "quote" };
  // "İzinliyim / kapalıyım / çalışmıyorum" izin isteğidir. "Boşum / müsaitim" tersidir: usta iş alabileceğini söyler.
  if (/\b(izinliyim|izin al\w*|izin yap\w*|izin kullan\w*|izne cik\w*|kapaliyim|kapat\w*|calismiyorum|calismayacagim|calismam|yokum|tatildeyim|gelemem|gelemiyorum|is almayacagim|is almiyorum)\b/.test(text)) {
    const parsed = parseDays(text, now);
    return { tool: "time_off", days: parsed.days, partial: parsed.partial };
  }
  if (/\b(bos\w*|musait\w*|uygun\w*)\b/.test(text)) return { tool: "free_hours", day: parseDays(text, now).days[0] ?? dayKeyIstanbul(now) };
  if (/\b(kazan\w*|hak edis\w*|ciro\w*|gelir\w*|ne kadar para)\b/.test(text)) return { tool: "earnings_month" };
  if (/\biptal\w*/.test(text)) return { tool: "cancelled" };
  if (/\b(gec kalan|gec kaldi\w*|gecik\w*)\b/.test(text)) return { tool: "overdue" };
  if (/\b(mesaj\w*|yazan\w*|cevap bekle\w*)\b/.test(text)) return { tool: "messages" };
  if (/\b(is|isim|isler\w*|randevu\w*|program\w*|takvim\w*|ne var)\b/.test(text)) {
    const district = text.match(/\b([a-z]{3,})'?(?:deki|daki|teki|taki)\b/)?.[1] ?? null;
    return { tool: "schedule", day: /\byarin\w*/.test(text) ? "tomorrow" : /\bbugun\w*/.test(text) ? "today" : "all", district };
  }
  return { tool: "unknown" };
}

const minutesOf = (value: string) => { const [h, m] = value.split(":").map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : Number.NaN; };
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const istanbulMinutes = (time: number) => minutesOf(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(time)));
const dayName = (key: string, now: number) => { const today = dayKeyIstanbul(now); return key === today ? "Bugün" : key === dayKeyIstanbul(now + DAY) ? "Yarın" : dayLabel(key); };

/** Çalışma saatinden o günün randevuları çıkarılır; kalan en az 30 dakikalık aralıklar boş sayılır. */
export function freeRanges(day: string, data: AssistantData): { window: [number, number] | null; busy: [number, number][]; free: [number, number][] } {
  const row = (data.hours ?? []).find(item => item.weekday === weekdayOf(day));
  const open = row ? minutesOf(row.starts_at) : Number.NaN, close = row ? minutesOf(row.ends_at) : Number.NaN;
  if (!Number.isFinite(open) || !Number.isFinite(close) || close <= open) return { window: null, busy: [], free: [] };
  const busy = (data.orders ?? [])
    .filter(order => serviceActiveStatuses.includes(order.status) && Number.isFinite(Date.parse(order.starts_at)) && Number.isFinite(Date.parse(order.ends_at)) && dayKeyIstanbul(Date.parse(order.starts_at)) === day)
    .map(order => [Math.max(open, istanbulMinutes(Date.parse(order.starts_at))), Math.min(close, dayKeyIstanbul(Date.parse(order.ends_at)) === day ? istanbulMinutes(Date.parse(order.ends_at)) : close)] as [number, number])
    .filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  let cursor = day === dayKeyIstanbul(data.now) ? Math.max(open, istanbulMinutes(data.now)) : open;
  const free: [number, number][] = [];
  for (const [start, end] of busy) { if (start - cursor >= 30) free.push([cursor, start]); cursor = Math.max(cursor, end); }
  if (close - cursor >= 30) free.push([cursor, close]);
  return { window: [open, close], busy, free };
}

const active = (orders: AssistantOrder[]) => orders
  .filter(order => serviceActiveStatuses.includes(order.status) && Number.isFinite(Date.parse(order.starts_at)))
  .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
const orderItems = (orders: AssistantOrder[], withDay: boolean) => orders.slice(0, ASSISTANT_MAX_ITEMS).map(order => ({
  text: `${withDay ? dayAndClock(order.starts_at) : clock(order.starts_at)} · ${label(order.service_name, 60)} · ${label(order.district_name, 40)}`,
  href: `/orders/${order.id}`,
}));
const more = (total: number) => (total > ASSISTANT_MAX_ITEMS ? ` İlk ${ASSISTANT_MAX_ITEMS} tanesini gösteriyorum.` : "");

export function answerProviderQuestion(question: ProviderQuestion, data: AssistantData): AssistantAnswer {
  const { now } = data;
  switch (question.tool) {
    case "schedule": {
      let list = active(data.orders ?? []).filter(order => !isOrderOverdue(order, now));
      const when = question.day === "today" ? "Bugün" : question.day === "tomorrow" ? "Yarın" : "Önünde";
      if (question.day !== "all") {
        const key = dayKey(question.day === "today" ? now : now + DAY);
        list = list.filter(order => dayKey(Date.parse(order.starts_at)) === key);
      }
      let place = "";
      if (question.district) {
        const wanted = question.district;
        const match = list.find(order => foldTurkish(order.district_name).includes(wanted));
        list = list.filter(order => foldTurkish(order.district_name).includes(wanted));
        place = match ? `${label(match.district_name, 40)} ilçesinde ` : "bu ilçede ";
      }
      if (!list.length) return { text: `${when} ${place}kayıtlı randevun yok.`, items: [], link: { href: "/provider-dashboard/calendar", label: "Takvimi aç" } };
      return { text: `${when} ${place}${list.length} işin var, saat sırasıyla:${more(list.length)}`, items: orderItems(list, question.day === "all"), link: { href: "/provider-dashboard/orders", label: "Tüm siparişler" } };
    }
    case "overdue": {
      const list = active(data.orders ?? []).filter(order => isOrderOverdue(order, now));
      if (!list.length) return { text: "Bitiş saati geçmiş açık işin yok.", items: [], link: null };
      return { text: `${list.length} işinin bitiş saati geçti. Bitenleri teslim koduyla kapat:${more(list.length)}`, items: orderItems(list, true), link: { href: "/provider-dashboard/orders?view=overdue", label: "Geciken işler" } };
    }
    case "earnings_month": {
      const rows = (data.completed ?? []).filter(row => Number.isSafeInteger(row.provider_gross_minor) && Number.isSafeInteger(row.commission_minor) && row.provider_gross_minor >= 0 && row.commission_minor >= 0);
      const link = { href: "/provider-dashboard/earnings", label: "Kazanç ayrıntısı" };
      if (!rows.length) return { text: "Bu ay tamamlanan işin yok; kazanç kaydın da yok.", items: [], link };
      const gross = rows.reduce((sum, row) => sum + row.provider_gross_minor, 0);
      const commission = rows.reduce((sum, row) => sum + row.commission_minor, 0);
      return { text: `Bu ay ${rows.length} iş tamamladın. Brüt hak edişin ${money(gross)}; FUWU komisyonu ${money(commission)} bundan ayrı tutuldu. Kesinleşen ödeme için kazanç sayfasına bak.`, items: [], link };
    }
    case "cancelled": {
      const list = [...(data.cancelled ?? [])].filter(order => Number.isFinite(Date.parse(order.starts_at))).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
      if (!list.length) return { text: "Son 30 günde iptal edilen işin yok.", items: [], link: null };
      return {
        text: `Son 30 günde ${list.length} işin iptal edildi:${more(list.length)}`,
        items: list.slice(0, ASSISTANT_MAX_ITEMS).map(order => ({ text: `${dayAndClock(order.starts_at)} · ${label(order.service_name, 60)}`, href: `/orders/${order.id}` })),
        link: { href: "/provider-dashboard/orders", label: "Tüm siparişler" },
      };
    }
    case "messages": {
      const list = (data.threads ?? []).filter(thread => thread.open && thread.unread > 0);
      if (!list.length) return { text: "Cevap bekleyen müşterin yok.", items: [], link: { href: "/provider-dashboard/messages", label: "Mesajları aç" } };
      return {
        text: `${list.length} müşterin cevap bekliyor:${more(list.length)}`,
        items: list.slice(0, ASSISTANT_MAX_ITEMS).map(thread => ({ text: `${label(thread.other_name, 40) || "Müşterin"} · ${label(thread.service_name, 60)}`, href: `/orders/${thread.order_id}#order-chat` })),
        link: { href: "/provider-dashboard/messages", label: "Mesajları aç" },
      };
    }
    case "free_hours": {
      const name = dayName(question.day, now);
      const link = { href: "/provider-dashboard/calendar", label: "Takvimi aç" };
      if ((data.daysOff ?? []).includes(question.day)) return { text: `${name} izinli görünüyorsun; o gün randevu alınmıyor.`, items: [], link };
      const { window, busy, free } = freeRanges(question.day, data);
      if (!window) return { text: `${name} için çalışma saati girmemişsin; müşteriler o gün randevu alamıyor.`, items: [], link: { href: "/provider-dashboard/calendar", label: "Saatlerimi gir" } };
      const hours = `${name} çalışma saatin ${hhmm(window[0])}–${hhmm(window[1])}.`;
      const booked = busy.length ? ` ${busy.length} randevun var.` : " Randevun yok.";
      if (!free.length) return { text: `${hours}${booked} Boş aralığın kalmadı.`, items: [], link };
      return { text: `${hours}${booked} Boş aralıkların: ${free.map(([start, end]) => `${hhmm(start)}–${hhmm(end)}`).join(", ")}.`, items: [], link };
    }
    case "time_off": {
      const link = { href: "/provider-dashboard/calendar", label: "Takvimi aç" };
      const note = question.partial ? "Saat aralığı kapatamıyorum; takvim yalnızca tam gün izin tutuyor. " : "";
      if (!question.days.length) return { text: `${note}Hangi gün izinli olacağını anlayamadım. "Cuma izinliyim" ya da "2 Ocak çalışmıyorum" gibi yazabilirsin.`, items: [], link };
      if (question.days.length > TIME_OFF_MAX_DAYS) return { text: `Bir seferde en fazla ${TIME_OFF_MAX_DAYS} gün izin ekleyebilirim. Daha uzun izin için Takvim ekranını kullan.`, items: [], link };
      const tooFar = question.days.filter(day => !inTimeOffRange(day, now));
      if (tooFar.length) return { text: `${dayLabel(tooFar[0])} için izin ekleyemiyorum; yalnızca bugünden 60 gün ileriye kadar ekleyebilirim.`, items: [], link };
      const off = new Set(data.daysOff ?? []);
      const fresh = question.days.filter(day => !off.has(day));
      if (!fresh.length) return { text: `${question.days.map(dayLabel).join(", ")} zaten izinli.`, items: [], link };
      const booked = active(data.orders ?? []).filter(order => fresh.includes(dayKeyIstanbul(Date.parse(order.starts_at))));
      const warning = booked.length ? ` Dikkat: bu ${fresh.length > 1 ? "günlerde" : "günde"} ${booked.length} randevun var; izin onları iptal etmez, işe gitmen gerekir.` : "";
      return {
        text: `${note}${fresh.map(dayLabel).join(", ")} ${fresh.length > 1 ? "günlerini" : "gününü"} tam gün izinli işaretleyeyim mi? Müşteriler ${fresh.length > 1 ? "o günlere" : "o güne"} yeni randevu alamaz.${warning}`,
        items: orderItems(booked, true),
        link,
        draft: { action: "time_off", days: fresh, confirmLabel: fresh.length > 1 ? `Evet, ${fresh.length} günü kapat` : "Evet, günü kapat" },
      };
    }
    case "handoff":
      if (question.topic === "crew") return { text: "Atamayı senin yerine yapmıyorum. Sipariş sayfasındaki \"Bu işe kim gidecek?\" bölümünden ekip üyeni seçebilirsin; müşteri gelecek kişinin adını görür.", items: [], link: { href: "/provider-dashboard/orders", label: "Siparişleri aç" } };
      return { text: "Teklif taslağı henüz hazırlayamıyorum. İş sırasında çıkan ek işi sipariş sayfasındaki ek iş bölümünden müşterinin onayına gönderebilirsin.", items: [], link: { href: "/provider-dashboard/orders", label: "Siparişleri aç" } };
    default:
      return { text: `Bunu anlayamadım. Şunları sorabilirsin: ${assistantExamples.join(" · ")}`, items: [], link: null };
  }
}
