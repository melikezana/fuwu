import { create } from "zustand";
import { demoProviderPoint } from "./track";
import { api } from "./api";
import { supabase } from "./supabase";
import { useDemoOrders } from "@/store/demoOrders";

// Martı TAG kalıbı: müşteri ile usta sipariş içinden yazışır ve birbirini FUWU santral numarası üzerinden arar.
// Gerçek numaralar hiçbir zaman gösterilmez; mesajlardaki numara, e-posta ve IBAN sunucuda maskelenir.
export type ChatMessage = { id: string; side: "customer" | "provider"; body: string; created_at: string; read: boolean; redacted?: boolean };
export type Chat = { side: "customer" | "provider"; open: boolean; messages: ChatMessage[] };
export type Position = { lat: number; lng: number };

const demo = () => !supabase;
// Demo adresi (Kadıköy): usta bu noktaya göre "uzaklıkta" çizilir.
export const DEMO_HOME: Position = { lat: 40.9875, lng: 29.0286 };

/** Sunucudaki maskelemeyle aynı kural (demo ve anlık önizleme için). */
export function redactContact(text: string) {
  return text
    .replace(/TR\s?\d{2}(\s?\d{4}){5}\s?\d{2}/gi, "[IBAN gizlendi]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[e-posta gizlendi]")
    .replace(/(\+?90[\s.-]?)?\(?0?[2-58]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}/g, "[numara gizlendi]");
}

type DemoChat = { byOrder: Record<string, ChatMessage[]>; add: (orderId: string, m: ChatMessage) => void };
export const useDemoChat = create<DemoChat>((set) => ({
  byOrder: {},
  add: (orderId, m) => set((s) => ({ byOrder: { ...s.byOrder, [orderId]: [...(s.byOrder[orderId] ?? []), m] } })),
}));
const replies = ["Merhaba, siparişini aldım. Randevu saatinde orada olacağım.", "Tamam, not aldım. Gelince zile basacağım.", "Yoldayım, birkaç dakikaya oradayım."];

export async function listMessages(orderId: string, after?: string): Promise<Chat> {
  if (demo()) {
    const list = useDemoChat.getState().byOrder[orderId] ?? [];
    return { side: "customer", open: true, messages: list.map((m) => (m.side === "customer" ? { ...m, read: list.some((x) => x.side === "provider" && x.created_at > m.created_at) } : m)) };
  }
  return api<Chat>(`/api/commerce/orders/${orderId}/messages`, { auth: true, query: after ? { after } : undefined });
}

export async function sendMessage(orderId: string, body: string): Promise<ChatMessage> {
  if (demo()) {
    const clean = redactContact(body.trim());
    const m: ChatMessage = { id: `d-${Date.now()}`, side: "customer", body: clean, created_at: new Date().toISOString(), read: false, redacted: clean !== body.trim() };
    const store = useDemoChat.getState();
    store.add(orderId, m);
    const count = (store.byOrder[orderId] ?? []).filter((x) => x.side === "provider").length;
    setTimeout(() => useDemoChat.getState().add(orderId, { id: `d-${Date.now()}-u`, side: "provider", body: replies[Math.min(count, replies.length - 1)], created_at: new Date().toISOString(), read: true }), 1400);
    return m;
  }
  const r = await api<{ message: ChatMessage }>(`/api/commerce/orders/${orderId}/messages`, { method: "POST", auth: true, body: { body } });
  return r.message;
}

export type ReportKind = "safety" | "complaint" | "no_show" | "unreachable";

/** Sipariş için güven ekibine şikâyet (karşı taraf görmez). */
export async function reportOrder(orderId: string, kind: ReportKind, reason: string): Promise<void> {
  if (demo()) return;
  await api<{ ok: boolean }>(`/api/commerce/orders/${orderId}`, { method: "POST", auth: true, body: { action: "report", kind, reason } });
}

/** "Ara" yalnızca FUWU santrali bağlıyken görünür; değilse yazışma yeterli (kapalıyken hep hata veren düğme olmasın). */
export async function callAvailable(orderId: string): Promise<boolean> {
  if (demo()) return true;
  const r = await api<{ available?: unknown }>(`/api/commerce/orders/${orderId}/call`).catch(() => null);
  return r?.available === true;
}

export async function startCall(orderId: string): Promise<string> {
  if (demo()) return "Demo: gerçekte telefonun birazdan FUWU numarasından çalar; açınca ustana bağlanırsın. İkiniz de birbirinizin numarasını görmezsiniz.";
  const r = await api<{ message?: string }>(`/api/commerce/orders/${orderId}/call`, { method: "POST", auth: true, body: {} });
  return r.message ?? "Telefonun birazdan FUWU numarasından çalacak.";
}

/** Usta yoldayken müşteriye ustanın konumu (yalnızca bu siparişte, yalnızca yolda iken). */
export async function providerPosition(orderId: string): Promise<Position | null> {
  if (demo()) {
    const order = useDemoOrders.getState().orders.find((o) => o.id === orderId);
    const d = order?.status === "PROVIDER_ON_THE_WAY" ? order.demo_distance_m : null;
    return d == null ? null : demoProviderPoint(DEMO_HOME, d, order?.demo_on_way_at);
  }
  return (await trackingPoints(orderId)).provider;
}

/**
 * Canlı takip noktaları: ustanın konumu (yalnızca yoldayken) ve siparişin varış noktası (müşteri adresi konumdan
 * seçtiyse). Varış noktası yoksa harita müşterinin o anki konumunu kullanır.
 */
export type OrderCrew = { name: string; faceReady: boolean };

/** Bu işe ustanın ekibinden biri atandıysa adı (müşteri kapıda karşılaştırır) ve Face ID'sinin hazır olup olmadığı. */
export async function orderCrew(orderId: string): Promise<OrderCrew | null> {
  if (demo()) return null;
  const r = await api<{ crew?: { name?: unknown; face_ready?: unknown } | null }>(`/api/commerce/orders/${orderId}`, { auth: true });
  return r.crew && typeof r.crew.name === "string" ? { name: r.crew.name, faceReady: r.crew.face_ready === true } : null;
}

export async function trackingPoints(orderId: string): Promise<{ provider: Position | null; destination: Position | null }> {
  if (demo()) return { provider: await providerPosition(orderId), destination: DEMO_HOME };
  const r = await api<{ providerPosition: Position | null; destination?: { lat: number; lng: number } | null }>(`/api/commerce/orders/${orderId}`, { auth: true });
  const d = r.destination;
  return { provider: r.providerPosition ?? null, destination: d && typeof d.lat === "number" && typeof d.lng === "number" ? { lat: d.lat, lng: d.lng } : null };
}

/** Müşterinin kendi puanı (ustaların verdiği puan ortalaması); henüz yoksa null. */
export async function myRating(): Promise<{ average: number; count: number } | null> {
  if (demo()) return null;
  const r = await api<{ rating: { average: number; count: number } | null }>("/api/account/rating", { auth: true });
  return r.rating;
}

export type OrderGuide = { prepare: string[]; included: string; askedQuestions: string[]; source: "ai" | "rules" };

/** Fuwi "usta gelmeden önce" kartı (yalnızca siparişin müşterisi, onaylı ve yoldaki siparişte). */
export async function orderGuide(orderId: string): Promise<OrderGuide | null> {
  if (demo()) return null;
  const r = await api<{ guide?: { prepare?: unknown; included?: unknown; askedQuestions?: unknown; source?: unknown } | null }>(`/api/commerce/orders/${orderId}/guide`, { auth: true });
  const g = r.guide;
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 5) : []);
  if (!g || !strings(g.prepare).length) return null;
  return { prepare: strings(g.prepare), included: typeof g.included === "string" ? g.included : "", askedQuestions: strings(g.askedQuestions).slice(0, 3), source: g.source === "ai" ? "ai" : "rules" };
}
