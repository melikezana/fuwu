import { isOrderOverdue, serviceActiveStatuses } from "@/lib/commerce/order-state";
import type { CommerceOrder } from "@/lib/commerce/types";

/**
 * Ustanın sekreteri: panelde dağınık duran işleri (geciken iş, cevap bekleyen müşteri, bugünkü ve yarınki
 * randevu, yanıtsız değerlendirme) öncelik sırasıyla en fazla dört kısa nota indirir. Kural tabanlıdır;
 * model çağırmaz, veri yazmaz, yalnızca ustanın kendi kayıtlarından okunan bilgiyi sıralar.
 */
export type SecretaryOrder = Pick<CommerceOrder, "id" | "service_name" | "district_name" | "starts_at" | "ends_at" | "status">;
export type SecretaryThread = { order_id: string; service_name: string; other_name: string; unread: number; open: boolean };
export type SecretaryNote = {
  kind: "overdue" | "message" | "soon" | "today" | "tomorrow" | "review" | "extra" | "confirm" | "on_the_way" | "payment";
  urgent: boolean;
  text: string;
  href: string;
  cta: string;
};
export type SecretaryAgenda = { greeting: string; notes: SecretaryNote[]; hidden: number };
export type SecretaryInput = { now: number; orders: SecretaryOrder[]; threads: SecretaryThread[]; unansweredReviews: number };

export const SECRETARY_MAX_NOTES = 4;
const SOON_MINUTES = 120;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const zone = "Europe/Istanbul";

const dayKey = (time: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(time));
const clock = (time: number) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(time));
const hour = (time: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date(time)));
const label = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);

export function secretaryGreeting(now: number) {
  const h = hour(now);
  return h < 5 ? "İyi geceler." : h < 11 ? "Günaydın." : h < 18 ? "İyi günler." : "İyi akşamlar.";
}

function wait(minutes: number) {
  if (minutes < 60) return `${Math.max(1, minutes)} dk`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} sa ${rest} dk` : `${Math.floor(minutes / 60)} sa`;
}

export function buildSecretaryAgenda(input: SecretaryInput): SecretaryAgenda {
  const { now } = input;
  const active = input.orders
    .filter(order => serviceActiveStatuses.includes(order.status) && Number.isFinite(Date.parse(order.starts_at)))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const notes: SecretaryNote[] = [];

  const overdue = active.filter(order => isOrderOverdue(order, now));
  if (overdue.length === 1) {
    notes.push({ kind: "overdue", urgent: true, text: `${label(overdue[0].service_name, 60)} işinin bitiş saati geçti. Bitirdiysen teslim kodunu gir.`, href: `/orders/${overdue[0].id}`, cta: "Siparişi aç" });
  } else if (overdue.length > 1) {
    notes.push({ kind: "overdue", urgent: true, text: `${overdue.length} işinin bitiş saati geçti. Bitenleri kapat.`, href: "/provider-dashboard/orders?view=overdue", cta: "Geciken işleri gör" });
  }

  const waiting = input.threads.filter(thread => thread.open && thread.unread > 0);
  if (waiting.length === 1) {
    const [thread] = waiting;
    notes.push({ kind: "message", urgent: true, text: `${label(thread.other_name, 40) || "Müşterin"} sana yazdı (${label(thread.service_name, 50)}). Cevap bekliyor.`, href: `/orders/${thread.order_id}#order-chat`, cta: "Cevap yaz" });
  } else if (waiting.length > 1) {
    notes.push({ kind: "message", urgent: true, text: `${waiting.length} müşterin cevap bekliyor.`, href: "/provider-dashboard/messages", cta: "Mesajları aç" });
  }

  // Bitiş saati geçmemiş işler: başlamış olsa da bugünün randevusu sayılır, geciken işle çift yazılmaz.
  const upcoming = active.filter(order => !isOrderOverdue(order, now));
  const today = upcoming.filter(order => dayKey(Date.parse(order.starts_at)) === dayKey(now));
  const next = today.find(order => Date.parse(order.starts_at) > now);
  const minutesLeft = next ? Math.round((Date.parse(next.starts_at) - now) / MINUTE) : null;
  if (next && minutesLeft !== null && minutesLeft <= SOON_MINUTES) {
    notes.push({ kind: "soon", urgent: true, text: `Sıradaki işine ${wait(minutesLeft)} kaldı: ${clock(Date.parse(next.starts_at))}, ${label(next.service_name, 60)}, ${label(next.district_name, 40)}.`, href: `/orders/${next.id}`, cta: "Siparişi aç" });
  }
  const restOfToday = today.filter(order => order.id !== (minutesLeft !== null && minutesLeft <= SOON_MINUTES ? next?.id : undefined));
  if (restOfToday.length > 0) {
    const first = restOfToday[0];
    const started = Date.parse(first.starts_at) <= now;
    const lead = restOfToday.length === 1 ? "Bugün 1 randevun var" : `Bugün ${restOfToday.length} randevun var`;
    notes.push({
      kind: "today",
      urgent: false,
      text: `${lead}. ${started ? "Süren iş" : "İlki"}: ${clock(Date.parse(first.starts_at))}, ${label(first.service_name, 60)}, ${label(first.district_name, 40)}.`,
      href: restOfToday.length === 1 ? `/orders/${first.id}` : "/provider-dashboard/orders",
      cta: restOfToday.length === 1 ? "Siparişi aç" : "Bugünkü işleri gör",
    });
  }

  const tomorrow = upcoming.filter(order => dayKey(Date.parse(order.starts_at)) === dayKey(now + DAY));
  if (tomorrow.length > 0) {
    notes.push({ kind: "tomorrow", urgent: false, text: `Yarın ${tomorrow.length} randevun var. İlki ${clock(Date.parse(tomorrow[0].starts_at))}, ${label(tomorrow[0].service_name, 60)}.`, href: tomorrow.length === 1 ? `/orders/${tomorrow[0].id}` : "/provider-dashboard/orders", cta: "Yarını gör" });
  }

  const reviews = Math.max(0, Math.floor(input.unansweredReviews) || 0);
  if (reviews > 0) {
    notes.push({ kind: "review", urgent: false, text: `${reviews} değerlendirme yanıtını bekliyor. Kısa bir teşekkür yeni müşteriye güven verir.`, href: "/provider-dashboard/reviews", cta: "Yanıtla" });
  }

  return { greeting: secretaryGreeting(now), notes: notes.slice(0, SECRETARY_MAX_NOTES), hidden: Math.max(0, notes.length - SECRETARY_MAX_NOTES) };
}
