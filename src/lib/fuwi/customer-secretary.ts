import { isHoldExpired } from "@/lib/commerce/order-state";
import { money } from "@/lib/commerce/display";
import type { CommerceOrder } from "@/lib/commerce/types";
import { SECRETARY_MAX_NOTES, secretaryGreeting, type SecretaryAgenda, type SecretaryNote } from "@/lib/providers/secretary";
import { dayKeyIstanbul } from "@/lib/providers/time-off";

/**
 * Müşterinin sekreteri: müşterinin kendi siparişlerinden "şimdi benden ne bekleniyor" sorusunu öncelik sırasıyla
 * en fazla dört nota indirir. Ustanın sekreterinden ayrıdır: müşteri yalnızca kendi siparişini, usta yalnızca kendi
 * işini görür. Kural tabanlıdır; model çağırmaz, veri yazmaz, olmayan randevu ya da tutar üretmez.
 */
export type CustomerOrder = Pick<CommerceOrder, "id" | "service_name" | "provider_name" | "starts_at" | "ends_at" | "status" | "expires_at"> & { service_completed_at?: string | null; customer_confirmed_at?: string | null };
export type CustomerExtra = { order_id: string; extra_minor: number };
export type CustomerThread = { order_id: string; service_name: string; other_name: string; unread: number; open: boolean };
export type CustomerReview = { id: string; service_name: string; provider_name: string };
export type CustomerSecretaryInput = { now: number; orders: CustomerOrder[]; extras: CustomerExtra[]; threads: CustomerThread[]; reviews: CustomerReview[] };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const SOON_MINUTES = 120;
const zone = "Europe/Istanbul";
const clock = (value: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const label = (value: string | null | undefined, max: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const wait = (minutes: number) => (minutes < 60 ? `${Math.max(1, minutes)} dk` : minutes % 60 ? `${Math.floor(minutes / 60)} sa ${minutes % 60} dk` : `${Math.floor(minutes / 60)} sa`);

export function buildCustomerAgenda(input: CustomerSecretaryInput): SecretaryAgenda {
  const { now } = input;
  const orders = input.orders.filter(order => Number.isFinite(Date.parse(order.starts_at))).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const byId = new Map(orders.map(order => [order.id, order]));
  const notes: SecretaryNote[] = [];

  // 1. Ek iş onayı: usta kapıda bekliyor olabilir; tutar yalnızca kayıttaki geçerli tutarsa yazılır.
  const extras = input.extras.filter(extra => byId.get(extra.order_id)?.status === "IN_PROGRESS");
  if (extras.length === 1) {
    const order = byId.get(extras[0].order_id)!;
    const amount = Number.isSafeInteger(extras[0].extra_minor) && extras[0].extra_minor > 0 ? ` (${money(extras[0].extra_minor)})` : "";
    notes.push({ kind: "extra", urgent: true, text: `${label(order.provider_name, 40) || "Ustan"} ek iş önerdi${amount}. Sen onaylamadan ücret eklenmez.`, href: `/orders/${order.id}`, cta: "Öneriyi gör" });
  } else if (extras.length > 1) {
    notes.push({ kind: "extra", urgent: true, text: `${extras.length} siparişinde ek iş önerisi onayını bekliyor. Sen onaylamadan ücret eklenmez.`, href: "/account?view=active", cta: "Siparişleri aç" });
  }

  // 2. İş bitti, müşteri onayı bekleniyor.
  const finished = orders.filter(order => order.status === "IN_PROGRESS" && order.service_completed_at && !order.customer_confirmed_at);
  if (finished.length) {
    const [order] = finished;
    notes.push({ kind: "confirm", urgent: true, text: finished.length === 1 ? `${label(order.provider_name, 40) || "Ustan"} işi bitirdiğini bildirdi (${label(order.service_name, 50)}). Kontrol edip onayla.` : `${finished.length} hizmette usta işi bitirdiğini bildirdi. Kontrol edip onayla.`, href: finished.length === 1 ? `/orders/${order.id}` : "/account?view=active", cta: "Kontrol et" });
  }

  // 3. Usta yolda.
  const onTheWay = orders.find(order => order.status === "PROVIDER_ON_THE_WAY");
  if (onTheWay) notes.push({ kind: "on_the_way", urgent: true, text: `${label(onTheWay.provider_name, 40) || "Ustan"} yola çıktı (${label(onTheWay.service_name, 50)}).`, href: `/order-tracking/${onTheWay.id}`, cta: "Canlı takip" });

  // 4. Ustadan gelen okunmamış mesaj.
  const waiting = input.threads.filter(thread => thread.open && thread.unread > 0);
  if (waiting.length === 1) notes.push({ kind: "message", urgent: true, text: `${label(waiting[0].other_name, 40) || "Ustan"} sana yazdı (${label(waiting[0].service_name, 50)}).`, href: `/orders/${waiting[0].order_id}#order-chat`, cta: "Mesajı aç" });
  else if (waiting.length > 1) notes.push({ kind: "message", urgent: true, text: `${waiting.length} siparişinde okunmamış mesajın var.`, href: "/account?view=messages", cta: "Mesajları aç" });

  // 5. Ödemesi tamamlanmamış, süresi dolmamış randevu.
  const hold = orders.find(order => order.status === "PENDING_PAYMENT" && Number.isFinite(Date.parse(order.expires_at)) && !isHoldExpired(order, now));
  if (hold) notes.push({ kind: "payment", urgent: true, text: `${label(hold.service_name, 50)} randevun ${clock(hold.expires_at)}'e kadar senin için tutuluyor. Siparişi tamamlamazsan saat başkasına açılır.`, href: `/orders/${hold.id}`, cta: "Siparişi tamamla" });

  // 6-7. Bugünkü ve yarınki onaylı randevular.
  const confirmed = orders.filter(order => order.status === "CONFIRMED" && Date.parse(order.starts_at) > now);
  const today = confirmed.filter(order => dayKeyIstanbul(Date.parse(order.starts_at)) === dayKeyIstanbul(now));
  if (today.length) {
    const [next] = today;
    const minutes = Math.round((Date.parse(next.starts_at) - now) / MINUTE);
    const who = label(next.provider_name, 40);
    notes.push({ kind: "today", urgent: minutes <= SOON_MINUTES, text: `${minutes <= SOON_MINUTES ? `Randevuna ${wait(minutes)} kaldı` : `Bugün ${clock(next.starts_at)}'te randevun var`}: ${label(next.service_name, 50)}${who ? `, ${who}` : ""}.${today.length > 1 ? ` Bugün ${today.length - 1} randevun daha var.` : ""}`, href: `/orders/${next.id}`, cta: "Siparişi aç" });
  }
  const tomorrow = confirmed.filter(order => dayKeyIstanbul(Date.parse(order.starts_at)) === dayKeyIstanbul(now + DAY));
  if (tomorrow.length) notes.push({ kind: "tomorrow", urgent: false, text: `Yarın ${clock(tomorrow[0].starts_at)}'te randevun var: ${label(tomorrow[0].service_name, 50)}.${tomorrow.length > 1 ? ` Yarın ${tomorrow.length - 1} randevun daha var.` : ""}`, href: tomorrow.length === 1 ? `/orders/${tomorrow[0].id}` : "/account?view=upcoming", cta: "Randevuyu gör" });

  // 8. Değerlendirme bekleyen hizmet.
  if (input.reviews.length === 1) notes.push({ kind: "review", urgent: false, text: `${label(input.reviews[0].provider_name, 40) || "Ustan"} ile ${label(input.reviews[0].service_name, 50)} işin nasıldı? Yorumun başka müşterilere yol gösterir.`, href: `/orders/${input.reviews[0].id}#order-review`, cta: "Değerlendir" });
  else if (input.reviews.length > 1) notes.push({ kind: "review", urgent: false, text: `${input.reviews.length} hizmetin değerlendirmeni bekliyor.`, href: "/account?view=reviews", cta: "Değerlendir" });

  return { greeting: secretaryGreeting(now), notes: notes.slice(0, SECRETARY_MAX_NOTES), hidden: Math.max(0, notes.length - SECRETARY_MAX_NOTES) };
}
