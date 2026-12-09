import { sendNotification } from "web-push";

/**
 * Web sitesi bildirimleri (Web Push, VAPID). Mobil uygulamadaki bildirimlerin site karşılığı:
 * müşteri siparişini takip ederken "Ustan yola çıktı" gibi haberleri tarayıcıdan alır.
 *
 * Güvenlik: sunucu aboneliğin uç noktasına istek atar; bu yüzden uç nokta yalnızca bilinen tarayıcı
 * bildirim servislerinden biri olabilir (SSRF önlemi). Anahtarlar ortam değişkenindedir; yoksa
 * özellik kapalıdır ve hiçbir akış bozulmaz.
 */

export type WebPushSubscription = { endpoint: string; p256dh: string; auth: string };
export type WebPushPayload = { title: string; body: string; path: string };

const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

export function isAllowedPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && !url.username && !url.password && endpoint.length <= 1000 && PUSH_HOSTS.some(pattern => pattern.test(url.hostname));
  } catch {
    return false;
  }
}

export function validSubscription(value: unknown): WebPushSubscription | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = typeof raw.endpoint === "string" ? raw.endpoint.trim() : "";
  const p256dh = typeof raw.keys?.p256dh === "string" ? raw.keys.p256dh : "";
  const auth = typeof raw.keys?.auth === "string" ? raw.keys.auth : "";
  if (!isAllowedPushEndpoint(endpoint) || !/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,100}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

export function webPushKeys(env: Record<string, string | undefined> = process.env) {
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject = env.VAPID_SUBJECT?.trim() || "mailto:fuwuhizmet@gmail.com";
  return publicKey && privateKey ? { publicKey, privateKey, subject } : null;
}

type Sender = (subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string, options: Record<string, unknown>) => Promise<unknown>;

/** Gönderir; tarayıcının "abonelik bitti" dediği (404/410) uç noktaları silinmek üzere döner. */
export async function sendWebPush(subscriptions: WebPushSubscription[], payload: WebPushPayload, deps: { send?: Sender; keys?: ReturnType<typeof webPushKeys> } = {}): Promise<{ expired: string[]; sent: number }> {
  const keys = deps.keys === undefined ? webPushKeys() : deps.keys;
  if (!keys) return { expired: [], sent: 0 };
  const send: Sender = deps.send ?? ((subscription, body, options) => sendNotification(subscription, body, options));
  const body = JSON.stringify({ title: payload.title.slice(0, 80), body: payload.body.slice(0, 200), path: payload.path });
  const expired: string[] = [];
  let sent = 0;
  for (const subscription of subscriptions.filter(item => isAllowedPushEndpoint(item.endpoint)).slice(0, 10)) {
    try {
      await send({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, body, { TTL: 3600, urgency: "high", timeout: 8000, vapidDetails: { subject: keys.subject, publicKey: keys.publicKey, privateKey: keys.privateKey } });
      sent += 1;
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) expired.push(subscription.endpoint);
    }
  }
  return { expired, sent };
}
