import { api } from "./api";
import { supabase } from "./supabase";
import { useDemoOrders } from "@/store/demoOrders";
import { DISTANCE_CONTRACT_VERSION, type LegalParty } from "./legal/distance-contract";
import type { Order, Quote, Slot } from "./types";

// Satın alma web ile aynı sunucu uçlarından geçer: fiyat, saat ve sözleşme her zaman sunucuda doğrulanır.

export async function fetchWeekSlots(offeringId: string, districtId: string, day: string) {
  const data = await api<{ days: { day: string; slots: Slot[] }[] }>("/api/commerce/slots", {
    query: { offering: offeringId, district: districtId, day, days: "7" },
  });
  return data.days;
}

export async function fetchQuote(offeringId: string, addons: string): Promise<Quote> {
  const data = await api<{ quote: Quote }>("/api/commerce/quote", { query: { offering: offeringId, ...(addons ? { addons } : {}) } });
  return data.quote;
}

export type LegalInfo = { ready: boolean; provider: LegalParty | null; intermediary: LegalParty | null; versionOk: boolean };

export async function fetchLegal(offeringId: string): Promise<LegalInfo> {
  const data = await api<{ legal: { ready?: boolean; version?: string; provider?: LegalParty | null; intermediary?: LegalParty | null } }>(
    "/api/commerce/legal",
    { query: { offering: offeringId }, auth: true },
  );
  const versionOk = data.legal?.version === DISTANCE_CONTRACT_VERSION;
  return { ready: data.legal?.ready === true && versionOk, provider: data.legal?.provider ?? null, intermediary: data.legal?.intermediary ?? null, versionOk };
}

export type PlaceOrderInput = {
  offeringId: string;
  districtId: string;
  startsAt: string;
  address: string;
  note: string | null;
  addons: string;
  expectedTotalMinor: number;
  termsVersion: string;
  earlyStartConsent: boolean;
  idempotencyKey: string;
};

export type PaymentMethod = "CARD" | "PAY_AT_DOOR";
export type PaymentOptions = { card: boolean; payAtDoor: boolean };

/** Açık ödeme yöntemleri: şirket kurulana kadar kapıda ödeme; kart açılınca ikisi birden sunulur. */
export async function fetchPaymentOptions(): Promise<PaymentOptions> {
  const data = await api<{ card?: unknown; payAtDoor?: unknown }>("/api/commerce/payment-options");
  return { card: data.card === true, payAtDoor: data.payAtDoor === true };
}

export async function placeOrder(input: PlaceOrderInput & { paymentMethod: PaymentMethod }) {
  const data = await api<{ order: { id: string; status: string } }>("/api/commerce/orders", {
    method: "POST",
    auth: true,
    body: {
      ...input,
      feeConsent: true,
      legalAccepted: true,
      legalVersion: DISTANCE_CONTRACT_VERSION,
    },
  });
  return data.order;
}

/** iyzico ödeme sayfasını başlatır; dönen adres uygulama içi tarayıcıda açılır. */
export async function startCardPayment(orderId: string): Promise<string> {
  const data = await api<{ paymentPageUrl: string }>("/api/commerce/checkout", { method: "POST", auth: true, body: { orderId } });
  return data.paymentPageUrl;
}

export async function listOrders(): Promise<Order[]> {
  if (!supabase) return useDemoOrders.getState().orders;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data, error } = await supabase
    .from("commerce_orders")
    .select("*")
    .eq("customer_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("orders_unavailable");
  return (data ?? []) as Order[];
}

export async function getOrder(id: string): Promise<Order | null> {
  if (!supabase) return useDemoOrders.getState().orders.find((o) => o.id === id) ?? null;
  const { data, error } = await supabase.from("commerce_orders").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("orders_unavailable");
  return data as Order | null;
}

export type PayTransfer = { iban: string; holder: string };

export async function getOrderProvider(id: string) {
  if (!supabase) return null;
  const data = await api<{ provider: { name: string; profile_image_url: string | null } | null }>(`/api/commerce/orders/${id}`, { auth: true });
  return data.provider;
}

/** Şirket kurulana kadar: iş başladıktan sonra müşteriye ustanın IBAN'ı (usta eklediyse). Yoksa nakit. */
export async function getOrderTransfer(id: string): Promise<PayTransfer | null> {
  if (!supabase) return null;
  const data = await api<{ transfer?: PayTransfer | null }>(`/api/commerce/orders/${id}`, { auth: true });
  return data.transfer && /^TR\d{24}$/.test(data.transfer.iban) ? data.transfer : null;
}

/** İş sırasında ek iş (Martı TAG'deki "ek durak" gibi): usta önerir, müşteri onaylamadan tutara eklenmez. */
export type OrderExtra = { id: string; scope: string; title: string | null; quantity: number | null; extra_minor: number; status: "proposed" | "accepted" | "declined" };
export async function getOrderExtras(id: string): Promise<{ changes: OrderExtra[]; extrasMinor: number }> {
  if (!supabase) return { changes: [], extrasMinor: 0 };
  const data = await api<{ changes?: OrderExtra[]; extrasMinor?: number }>(`/api/commerce/orders/${id}`, { auth: true });
  const changes = Array.isArray(data.changes) ? data.changes : [];
  return { changes, extrasMinor: Number(data.extrasMinor) || changes.filter((c) => c.status === "accepted").reduce((sum, c) => sum + c.extra_minor, 0) };
}
export async function decideExtra(id: string, changeId: string, accept: boolean) {
  return api<{ ok: true }>(`/api/commerce/orders/${id}`, { method: "POST", auth: true, body: { action: "scope_change", changeId, accept } });
}

export async function issueDoorCode(id: string) {
  if (!supabase) return { code: String(100000 + Math.floor(Math.random() * 900000)), expires_at: new Date(Date.now() + 15 * 60000).toISOString() };
  return api<{ code: string; expires_at: string }>(`/api/commerce/orders/${id}`, { method: "POST", auth: true, body: { action: "service_code" } });
}

/** Konum yan yana göstermezse müşteri "Usta yanımda" der ve kodu açar (usta yine Face ID ile doğrular). */
export async function attestArrival(id: string) {
  if (!supabase) return issueDoorCode(id);
  return api<{ code: string; expires_at: string }>(`/api/commerce/orders/${id}`, { method: "POST", auth: true, body: { action: "attest_arrival" } });
}

export async function setOrderStatus(id: string, status: "CANCELLED" | "COMPLETED" | "DISPUTED") {
  if (!supabase) { useDemoOrders.getState().setStatus(id, status); return { ok: true as const }; }
  return api<{ ok: true }>(`/api/commerce/orders/${id}`, { method: "POST", auth: true, body: { status } });
}

export async function sendReview(id: string, rating: number, comment: string) {
  if (!supabase) return { ok: true as const };
  return api<{ ok: true }>(`/api/commerce/orders/${id}`, { method: "POST", auth: true, body: { action: "review", rating, comment } });
}

export const statusText: Record<Order["status"], string> = {
  PENDING_PAYMENT: "Ödeme bekleniyor",
  CONFIRMED: "Onaylandı",
  PROVIDER_ON_THE_WAY: "Usta yolda",
  IN_PROGRESS: "İş sürüyor",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal edildi",
  PAYMENT_FAILED: "Ödeme alınamadı",
  REFUND_PENDING: "İade sürüyor",
  REFUNDED: "İade edildi",
  DISPUTED: "Destek inceliyor",
};

/** Takip çubuğundaki adım (0–3); takip dışı durumlarda -1. */
export function progressStep(status: Order["status"]): number {
  return ({ CONFIRMED: 0, PROVIDER_ON_THE_WAY: 1, IN_PROGRESS: 2, COMPLETED: 3 } as Partial<Record<Order["status"], number>>)[status] ?? -1;
}
