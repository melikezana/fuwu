/**
 * Müşterinin sekreteri (web: src/lib/fuwi/customer-secretary.ts ile aynı kurallar): müşterinin kendi
 * siparişlerinden "şimdi benden ne bekleniyor" sorusunu öncelik sırasıyla en fazla dört nota indirir.
 * Kural tabanlıdır; model çağırmaz, veri yazmaz, olmayan randevu ya da tutar üretmez.
 * Bu dosya bilerek başka modül içe aktarmaz: scripts/secretary-check.mjs onu doğrudan çalıştırıp sınar.
 */
export type SecretaryOrder = {
  id: string; service_name: string; provider_name: string; starts_at: string; ends_at: string; status: string;
  expires_at?: string | null; service_completed_at?: string | null; customer_confirmed_at?: string | null;
};
export type SecretaryExtra = { order_id: string; extra_minor: number };
export type SecretaryThread = { order_id: string; service_name: string; other_name: string; unread: number; open: boolean };
export type SecretaryTarget = { screen: "order" | "chat" | "orders"; id?: string };
export type SecretaryNote = { kind: "extra" | "confirm" | "on_the_way" | "message" | "payment" | "today" | "tomorrow"; urgent: boolean; text: string; cta: string; target: SecretaryTarget };
export type SecretaryAgenda = { greeting: string; notes: SecretaryNote[]; hidden: number };
export type SecretaryInput = { now: number; orders: SecretaryOrder[]; extras: SecretaryExtra[]; threads: SecretaryThread[] };

export const SECRETARY_MAX_NOTES = 4;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const SOON_MINUTES = 120;
// Türkiye yıl boyu UTC+3: cihazın saat dilimi ne olursa olsun gün ve saat İstanbul'a göre hesaplanır.
const istanbul = (time: number) => new Date(time + 3 * 60 * MINUTE);
const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (time: number) => { const d = istanbul(time); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const clock = (value: string) => { const d = istanbul(Date.parse(value)); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const label = (value: string | null | undefined, max: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const wait = (minutes: number) => (minutes < 60 ? `${Math.max(1, minutes)} dk` : minutes % 60 ? `${Math.floor(minutes / 60)} sa ${minutes % 60} dk` : `${Math.floor(minutes / 60)} sa`);
const lira = (minor: number) => {
  const whole = String(Math.floor(minor / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return minor % 100 ? `${whole},${pad(minor % 100)} ₺` : `${whole} ₺`;
};

export function secretaryGreeting(now: number) {
  const hour = istanbul(now).getUTCHours();
  return hour < 5 ? "İyi geceler." : hour < 11 ? "Günaydın." : hour < 18 ? "İyi günler." : "İyi akşamlar.";
}

export function buildCustomerAgenda(input: SecretaryInput): SecretaryAgenda {
  const { now } = input;
  const orders = input.orders.filter((order) => Number.isFinite(Date.parse(order.starts_at))).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const byId = new Map(orders.map((order) => [order.id, order]));
  const notes: SecretaryNote[] = [];

  const extras = input.extras.filter((extra) => byId.get(extra.order_id)?.status === "IN_PROGRESS");
  if (extras.length === 1) {
    const order = byId.get(extras[0].order_id)!;
    const amount = Number.isSafeInteger(extras[0].extra_minor) && extras[0].extra_minor > 0 ? ` (${lira(extras[0].extra_minor)})` : "";
    notes.push({ kind: "extra", urgent: true, text: `${label(order.provider_name, 40) || "Ustan"} ek iş önerdi${amount}. Sen onaylamadan ücret eklenmez.`, cta: "Öneriyi gör", target: { screen: "order", id: order.id } });
  } else if (extras.length > 1) {
    notes.push({ kind: "extra", urgent: true, text: `${extras.length} siparişinde ek iş önerisi onayını bekliyor. Sen onaylamadan ücret eklenmez.`, cta: "Siparişleri gör", target: { screen: "orders" } });
  }

  const finished = orders.filter((order) => order.status === "IN_PROGRESS" && order.service_completed_at && !order.customer_confirmed_at);
  if (finished.length === 1) notes.push({ kind: "confirm", urgent: true, text: `${label(finished[0].provider_name, 40) || "Ustan"} işi bitirdiğini bildirdi (${label(finished[0].service_name, 50)}). Kontrol edip onayla.`, cta: "Kontrol et", target: { screen: "order", id: finished[0].id } });
  else if (finished.length > 1) notes.push({ kind: "confirm", urgent: true, text: `${finished.length} hizmette usta işi bitirdiğini bildirdi. Kontrol edip onayla.`, cta: "Siparişleri gör", target: { screen: "orders" } });

  const onTheWay = orders.find((order) => order.status === "PROVIDER_ON_THE_WAY");
  if (onTheWay) notes.push({ kind: "on_the_way", urgent: true, text: `${label(onTheWay.provider_name, 40) || "Ustan"} yola çıktı (${label(onTheWay.service_name, 50)}).`, cta: "Takip et", target: { screen: "order", id: onTheWay.id } });

  const waiting = input.threads.filter((thread) => thread.open && thread.unread > 0);
  if (waiting.length === 1) notes.push({ kind: "message", urgent: true, text: `${label(waiting[0].other_name, 40) || "Ustan"} sana yazdı (${label(waiting[0].service_name, 50)}).`, cta: "Mesajı aç", target: { screen: "chat", id: waiting[0].order_id } });
  else if (waiting.length > 1) notes.push({ kind: "message", urgent: true, text: `${waiting.length} siparişinde okunmamış mesajın var.`, cta: "İlk mesajı aç", target: { screen: "chat", id: waiting[0].order_id } });

  const hold = orders.find((order) => order.status === "PENDING_PAYMENT" && !!order.expires_at && Number.isFinite(Date.parse(order.expires_at)) && Date.parse(order.expires_at) > now);
  if (hold) notes.push({ kind: "payment", urgent: true, text: `${label(hold.service_name, 50)} randevun ${clock(hold.expires_at!)}'e kadar senin için tutuluyor. Siparişi tamamlamazsan saat başkasına açılır.`, cta: "Siparişi tamamla", target: { screen: "order", id: hold.id } });

  const confirmed = orders.filter((order) => order.status === "CONFIRMED" && Date.parse(order.starts_at) > now);
  const today = confirmed.filter((order) => dayKey(Date.parse(order.starts_at)) === dayKey(now));
  if (today.length) {
    const [next] = today;
    const minutes = Math.round((Date.parse(next.starts_at) - now) / MINUTE);
    const who = label(next.provider_name, 40);
    notes.push({ kind: "today", urgent: minutes <= SOON_MINUTES, text: `${minutes <= SOON_MINUTES ? `Randevuna ${wait(minutes)} kaldı` : `Bugün ${clock(next.starts_at)}'te randevun var`}: ${label(next.service_name, 50)}${who ? `, ${who}` : ""}.${today.length > 1 ? ` Bugün ${today.length - 1} randevun daha var.` : ""}`, cta: "Siparişi aç", target: { screen: "order", id: next.id } });
  }
  const tomorrow = confirmed.filter((order) => dayKey(Date.parse(order.starts_at)) === dayKey(now + DAY));
  if (tomorrow.length) notes.push({ kind: "tomorrow", urgent: false, text: `Yarın ${clock(tomorrow[0].starts_at)}'te randevun var: ${label(tomorrow[0].service_name, 50)}.${tomorrow.length > 1 ? ` Yarın ${tomorrow.length - 1} randevun daha var.` : ""}`, cta: "Randevuyu gör", target: { screen: "order", id: tomorrow[0].id } });

  return { greeting: secretaryGreeting(now), notes: notes.slice(0, SECRETARY_MAX_NOTES), hidden: Math.max(0, notes.length - SECRETARY_MAX_NOTES) };
}
