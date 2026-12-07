import { create } from "zustand";
import type { Order, OrderStatus } from "@/lib/types";

// Yalnızca demo modunda (Supabase bağlı değilken) akışın sonuna kadar gezilebilsin diye cihazda tutulan örnek siparişler.
type DemoOrders = {
  orders: Order[];
  add: (order: Order) => void;
  setStatus: (id: string, status: OrderStatus, patch?: Partial<Order>) => void;
};

export const useDemoOrders = create<DemoOrders>((set) => ({
  orders: [],
  add: (order) => set((s) => ({ orders: [order, ...s.orders] })),
  setStatus: (id, status, patch) => set((s) => ({ orders: s.orders.map((o) => (o.id === id ? { ...o, ...patch, status } : o)) })),
}));

/** Demo sunumunda siparişi bir sonraki adıma geçirir: yola çıktı → kapıya geldi → kodu girdi → işi bitirdi. */
export function demoNextLabel(order: Order): string | null {
  if (order.status === "CONFIRMED") return "Demo: usta yola çıksın";
  if (order.status === "PROVIDER_ON_THE_WAY" && (order.demo_distance_m ?? 9999) > 200) return "Demo: usta kapıya gelsin";
  if (order.status === "PROVIDER_ON_THE_WAY") return "Demo: usta kapı kodunu girsin";
  if (order.status === "IN_PROGRESS" && !order.service_completed_at) return "Demo: usta işi bitirsin";
  return null;
}

export function advanceDemo(order: Order) {
  const { setStatus } = useDemoOrders.getState();
  if (order.status === "CONFIRMED") return setStatus(order.id, "PROVIDER_ON_THE_WAY", { demo_distance_m: 1200, demo_on_way_at: new Date().toISOString() });
  if (order.status === "PROVIDER_ON_THE_WAY" && (order.demo_distance_m ?? 9999) > 200) return setStatus(order.id, "PROVIDER_ON_THE_WAY", { demo_distance_m: 35 });
  if (order.status === "PROVIDER_ON_THE_WAY") return setStatus(order.id, "IN_PROGRESS", { arrival_verified_at: new Date().toISOString(), service_completed_at: null });
  if (order.status === "IN_PROGRESS" && !order.service_completed_at) return setStatus(order.id, "IN_PROGRESS", { service_completed_at: new Date().toISOString() });
}
