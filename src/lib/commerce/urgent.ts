import type { OrderEvent } from "@/lib/commerce/types";

/** Acil iş: randevu başlangıcı siparişin oluşturulmasından 3 saat içinde. provider_quality_snapshot ile aynı kural. */
export const URGENT_WINDOW_MS = 3 * 60 * 60 * 1000;
export const URGENT_TARGET_MINUTES = 30;

export function isUrgentOrder(order: { created_at: string; starts_at: string }) {
  return Date.parse(order.starts_at) - Date.parse(order.created_at) < URGENT_WINDOW_MS;
}

/** Onaydan "yola çıktım"a kadar geçen dakika; olay yoksa null. */
export function urgentResponseMinutes(events: OrderEvent[]) {
  const confirmed = events.find(event => event.status === "CONFIRMED")?.created_at;
  const onTheWay = events.find(event => event.status === "PROVIDER_ON_THE_WAY")?.created_at;
  if (!confirmed || !onTheWay) return null;
  return Math.max(0, Math.round((Date.parse(onTheWay) - Date.parse(confirmed)) / 60_000));
}

/** Sipariş ekranındaki acil iş satırı: sayaç çalışıyor / yola çıkıldı (süre) / hedef aşıldı. */
export function urgentLine(order: { created_at: string; starts_at: string; status: string }, events: OrderEvent[], now: number | null) {
  if (!isUrgentOrder(order)) return null;
  const minutes = urgentResponseMinutes(events);
  if (minutes != null) return { tone: minutes <= URGENT_TARGET_MINUTES ? "good" : "late", text: `Acil iş · usta onaydan ${minutes} dakika sonra yola çıktı${minutes > URGENT_TARGET_MINUTES ? ` (hedef ${URGENT_TARGET_MINUTES} dk)` : ""}.` } as const;
  if (order.status !== "CONFIRMED") return null;
  const confirmed = events.find(event => event.status === "CONFIRMED")?.created_at;
  const waited = confirmed && now ? Math.max(0, Math.round((now - Date.parse(confirmed)) / 60_000)) : null;
  return { tone: waited != null && waited > URGENT_TARGET_MINUTES ? "late" : "wait", text: waited == null ? "Acil iş · ustanın yola çıkma süresi sayılıyor." : `Acil iş · ustanın yola çıkması bekleniyor: ${waited} dk (hedef ${URGENT_TARGET_MINUTES} dk).` } as const;
}
