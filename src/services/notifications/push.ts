import { after } from "next/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { sendWebPush, type WebPushSubscription } from "./web-push";

/**
 * Mobil anlık bildirimler (Expo Push). Müşteri, siparişinde önemli bir şey olduğunda haber alır:
 * usta yola çıktı, iş başladı, iş bitti, ustandan mesaj var. (Ustalar yeni siparişi SMS ile alır.)
 *
 * Gizlilik: bildirim kilit ekranında görünür; adres, ad, telefon ya da mesaj içeriği taşımaz, yalnızca
 * hizmet adı ve durum. Token'lar istemciye kapalı tabloda tutulur; geçersiz token kendiliğinden silinir.
 * Gönderim isteği bekletmez (after) ve hiçbir akışı bozmaz.
 */

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
export const PUSH_TOKEN_PATTERN = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;
export const MAX_TOKENS_PER_USER = 10;

export type PushMessage = { title: string; body: string; data: { orderId: string; path: string } };
type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const shortService = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 60) || "Siparişin";

/** Durum → müşteriye gidecek bildirim. Müşteriyi ilgilendirmeyen durumlar için null. */
export function orderStatusPush(status: string, serviceName: string, orderId: string): PushMessage | null {
  const service = shortService(serviceName);
  const data = { orderId, path: `/siparis/${orderId}` };
  switch (status) {
    case "CONFIRMED": return { title: "Siparişin onaylandı", body: `${service} randevun kesinleşti.`, data };
    case "PROVIDER_ON_THE_WAY": return { title: "Ustan yola çıktı", body: `${service} için ustan yolda. Uygulamadan takip edebilirsin.`, data };
    case "IN_PROGRESS": return { title: "İş başladı", body: `${service} işine başlandı.`, data };
    case "COMPLETED": return { title: "İş tamamlandı", body: `${service} bitti. Nasıldı? Ustanı puanla.`, data };
    case "CANCELLED": return { title: "Sipariş iptal edildi", body: `${service} siparişin iptal edildi. Ayrıntılar uygulamada.`, data };
    case "REFUND_PENDING": return { title: "İade başlatıldı", body: `${service} siparişin için iade süreci başladı.`, data };
    default: return null;
  }
}

export function chatPush(serviceName: string, orderId: string): PushMessage {
  return { title: "Ustandan yeni mesaj", body: `${shortService(serviceName)} siparişinle ilgili yeni bir mesajın var.`, data: { orderId, path: `/mesaj/${orderId}` } };
}

/** Expo'ya gönderir; kalıcı olarak geçersiz token'ları döner (silinmek üzere). */
export async function deliverPush(tokens: string[], message: PushMessage, options: { fetchImpl?: FetchLike; accessToken?: string } = {}): Promise<{ invalid: string[]; sent: number }> {
  const valid = [...new Set(tokens.filter(token => PUSH_TOKEN_PATTERN.test(token)))];
  if (!valid.length) return { invalid: [], sent: 0 };
  const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
  if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;
  const invalid: string[] = [];
  let sent = 0;
  for (let i = 0; i < valid.length; i += 100) {
    const chunk = valid.slice(i, i + 100);
    const response = await (options.fetchImpl ?? fetch)(EXPO_PUSH_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(chunk.map(to => ({ to, title: message.title, body: message.body, data: message.data, sound: "default", priority: "high", channelId: "orders" }))),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) continue;
    const payload = (await response.json().catch(() => null)) as { data?: Array<{ status?: string; details?: { error?: string } }> } | null;
    (payload?.data ?? []).forEach((ticket, index) => {
      if (ticket?.status === "ok") sent += 1;
      else if (ticket?.details?.error === "DeviceNotRegistered" && chunk[index]) invalid.push(chunk[index]);
    });
  }
  return { invalid, sent };
}

function runLater(task: () => Promise<void>) {
  const safe = async () => { try { await task(); } catch { /* bildirim yardımcıdır; akışı etkilemez */ } };
  try { after(safe); } catch { void safe(); }
}

async function sendToUser(userId: string, message: PushMessage) {
  const db = createSupabaseServiceRoleClient();
  if (!db) return;
  const tokens = db.from("push_tokens" as never) as unknown as {
    select: (c: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: { token: string }[] | null }> } };
    delete: () => { in: (k: string, v: string[]) => Promise<unknown> };
  };
  const { data } = await tokens.select("token").eq("user_id", userId).limit(MAX_TOKENS_PER_USER);
  const result = await deliverPush((data ?? []).map(row => row.token), message, { accessToken: process.env.EXPO_ACCESS_TOKEN?.trim() || undefined });
  if (result.invalid.length) await tokens.delete().in("token", result.invalid);

  // Aynı haber web sitesindeki tarayıcı aboneliklerine de gider (sipariş sayfasına açılır).
  const web = db.from("web_push_subscriptions" as never) as unknown as {
    select: (c: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: WebPushSubscription[] | null }> } };
    delete: () => { in: (k: string, v: string[]) => Promise<unknown> };
  };
  const subs = await web.select("endpoint,p256dh,auth").eq("user_id", userId).limit(MAX_TOKENS_PER_USER);
  if (subs.data?.length) {
    const webResult = await sendWebPush(subs.data, { title: message.title, body: message.body, path: webPathFor(message) });
    if (webResult.expired.length) await web.delete().in("endpoint", webResult.expired);
  }
}

/** Mobil yol → web yolu: sipariş ve mesaj ekranı sitede sipariş sayfasıdır. */
export function webPathFor(message: PushMessage) {
  return `/orders/${message.data.orderId}`;
}

async function orderParties(orderId: string) {
  const db = createSupabaseServiceRoleClient();
  if (!db) return null;
  const { data } = await db.from("commerce_orders").select("customer_id,service_name").eq("id", orderId).maybeSingle();
  return data as { customer_id: string; service_name: string } | null;
}

/** Sipariş durumu değişince müşteriye bildirim (müşterinin kendi yaptığı değişiklik hariç). */
export function notifyOrderStatus(orderId: string, status: string, actorId: string) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (!order || order.customer_id === actorId) return;
    const message = orderStatusPush(status, order.service_name, orderId);
    if (message) await sendToUser(order.customer_id, message);
  });
}

// Art arda yazılan mesajlar telefonu titretip durmasın: aynı sipariş için 2 dakikada bir bildirim.
const lastChatPush = new Map<string, number>();
export function shouldSendChatPush(orderId: string, now = Date.now()) {
  const last = lastChatPush.get(orderId) ?? 0;
  if (now - last < 120_000) return false;
  lastChatPush.set(orderId, now);
  if (lastChatPush.size > 5000) lastChatPush.delete(lastChatPush.keys().next().value as string);
  return true;
}

/** Usta tarafı mesaj yazınca müşteriye bildirim. İçerik bildirimde yer almaz. */
export function notifyChatMessage(orderId: string, senderId: string) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (!order || order.customer_id === senderId || !shouldSendChatPush(orderId)) return;
    await sendToUser(order.customer_id, chatPush(order.service_name, orderId));
  });
}
