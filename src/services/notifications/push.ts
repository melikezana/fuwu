import { after } from "next/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { logWarn } from "@/lib/logger";
import { sendWebPush, type WebPushSubscription } from "./web-push";

/**
 * Anlık bildirimler (Expo Push + Web Push). Müşteri: usta yola çıktı, iş başladı, usta işi bitirdi (onay bekliyor),
 * ustandan mesaj var. Usta: yeni randevu, müşteri iptal etti, müşteri kapı kodunu açtı, müşteriden mesaj, iş onaylandı.
 * Usta yeni randevuyu ayrıca SMS ile de alır (Netgsm açıksa).
 *
 * Gizlilik: bildirim kilit ekranında görünür; adres, ad, telefon ya da mesaj içeriği taşımaz, yalnızca
 * hizmet adı ve durum. Token'lar istemciye kapalı tabloda tutulur; geçersiz token kendiliğinden silinir.
 * Gönderim isteği bekletmez (after) ve hiçbir akışı bozmaz.
 */

export const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
export const PUSH_TOKEN_PATTERN = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;
export const MAX_TOKENS_PER_USER = 10;

export type PushMessage = { title: string; body: string; data: { orderId: string; path: string; webPath?: string } };
export type ProviderEvent = "new_order" | "cancelled" | "disputed" | "confirmed" | "code_ready" | "customer_message" | "extra_accepted" | "extra_declined";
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

/** FUWU Rescue: usta randevuyu iptal etti; müşteri aynı hizmet için başka usta seçer. */
export function rescuePush(serviceName: string, orderId: string): PushMessage {
  return { title: "Ustan randevuyu iptal etti", body: `${shortService(serviceName)} için başka bir usta seçebilirsin; ücret alınmadı. Dokun, yeni usta bul.`, data: { orderId, path: `/siparis/${orderId}` } };
}
export function notifyRescue(orderId: string) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (order) await sendToUser(order.customer_id, rescuePush(order.service_name, orderId));
  });
}

/** Usta işi bitirdi dedi: müşteriden onay istenir. */
export function awaitingConfirmationPush(serviceName: string, orderId: string, options: { withPhotos?: boolean } = {}): PushMessage {
  const body = options.withPhotos ? `${shortService(serviceName)} işinin fotoğrafları ve notu seni bekliyor; kontrol et ve onayla.` : `${shortService(serviceName)} işini kontrol et ve onayla.`;
  return { title: "Usta işi bitirdi", body, data: { orderId, path: `/siparis/${orderId}` } };
}

/** Müşteri iş fotoğraflarına izin verince ustaya (ve ekip üyesine) haber: artık başlangıç/bitiş fotoğrafı çekebilir. */
export function workPhotoConsentPush(serviceName: string, orderId: string): PushMessage {
  return { title: "Fotoğraf izni verildi", body: `${shortService(serviceName)}: müşteri iş fotoğraflarına izin verdi. Başlarken 2, bitirince 2 fotoğraf çekebilirsin.`, data: { orderId, path: `/usta-is/${orderId}`, webPath: `/orders/${orderId}` } };
}
export function notifyWorkPhotoConsent(orderId: string, actorId: string) {
  runLater(async () => {
    const found = await orderProviderUsers(orderId);
    if (!found) return;
    const message = workPhotoConsentPush(found.order.service_name, orderId);
    for (const userId of found.users) if (userId !== actorId) await sendToUser(userId, message);
  });
}

const when = (startsAt: string | null | undefined) => {
  const date = startsAt ? new Date(startsAt) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }).format(date)
    : "";
};

/**
 * Ustaya gidecek bildirim. Mobil uygulamada dokununca usta paneli (web) açılır; sitede sipariş sayfası.
 * Müşterinin adı, telefonu ya da açık adresi yazılmaz.
 */
export function providerEventPush(event: ProviderEvent, order: { service_name: string; starts_at?: string | null; district_name?: string | null }, orderId: string): PushMessage {
  const service = shortService(order.service_name);
  const slot = [when(order.starts_at), order.district_name?.slice(0, 24)].filter(Boolean).join(" · ");
  const data = { orderId, path: `/usta-is/${orderId}` };
  switch (event) {
    case "new_order": return { title: "Yeni randevun var", body: `${service}${slot ? ` · ${slot}` : ""}. Ayrıntılar için dokun.`, data };
    case "cancelled": return { title: "Randevu iptal edildi", body: `${service}${slot ? ` · ${slot}` : ""} randevusunu müşteri iptal etti.`, data };
    case "disputed": return { title: "Müşteri sorun bildirdi", body: `${service} siparişinde sorun bildirildi. FUWU destek inceliyor.`, data };
    case "confirmed": return { title: "İş onaylandı", body: `${service} işini müşteri onayladı. Eline sağlık!`, data };
    case "code_ready": return { title: "Kapı kodu hazır", body: `Müşteri ${service} için kapı kodunu açtı. Kodu müşteriden iste.`, data };
    case "customer_message": return { title: "Müşteriden yeni mesaj", body: `${service} siparişinle ilgili yeni bir mesajın var.`, data };
    case "extra_accepted": return { title: "Ek iş onaylandı", body: `Müşteri ${service} siparişindeki ek işi onayladı. Toplam güncellendi.`, data };
    case "extra_declined": return { title: "Ek iş onaylanmadı", body: `Müşteri ${service} siparişindeki ek işi onaylamadı. İşe ekleme.`, data };
  }
}

/** Usta ek iş önerince müşteriye: tutar bildirimde yazmaz, onay sipariş ekranında verilir. */
export function extraProposedPush(serviceName: string, orderId: string): PushMessage {
  return { title: "Ustan ek iş önerdi", body: `${shortService(serviceName)} siparişinde ek iş ve tutarı onayını bekliyor. Onaylamadan eklenmez.`, data: { orderId, path: `/siparis/${orderId}` } };
}

export type ArrivalPresence = { distance_m?: number | null; site_distance_m?: number | null; near?: boolean; provider_at_site?: boolean } | null | undefined;
export type ArrivalStage = { stage: "near" | "door"; minutes: number | null };

/**
 * Ustanın konumuna göre varış aşaması (Trendyol Go / Martı gibi): kapıya ~200 m → "kapında"; adrese 3 km'den
 * yakın → "yaklaştı, ~X dk". Şehir içi ortalama ~21 km/sa (350 m/dk) ile kaba süre; en az 2 dk gösterilir.
 */
export function arrivalStage(presence: ArrivalPresence): ArrivalStage | null {
  if (!presence) return null;
  if (presence.provider_at_site || presence.near) return { stage: "door", minutes: null };
  // Önce sipariş adresine uzaklık (müşteri uygulamayı kapatmış olabilir), yoksa müşterinin canlı konumuna.
  const distance = presence.site_distance_m ?? presence.distance_m;
  if (typeof distance === "number" && Number.isFinite(distance) && distance > 0 && distance <= 3000) return { stage: "near", minutes: Math.max(2, Math.round(distance / 350)) };
  return null;
}

export function arrivalPush(stage: ArrivalStage, serviceName: string, orderId: string): PushMessage {
  const data = { orderId, path: `/siparis/${orderId}` };
  return stage.stage === "door"
    ? { title: "Ustan kapında", body: "Ustan geldi. Kimliğini doğrulayınca kapı kodunu ona söyle.", data }
    : { title: "Ustan yaklaştı", body: `${shortService(serviceName)} için ustan yaklaşık ${stage.minutes} dakika uzakta. Canlı konumunu uygulamadan izleyebilirsin.`, data };
}

/** Usta konum paylaşınca müşteriye varış bildirimi (aşama başına bir kez; çağıran taraf tekrarı engeller). */
export function notifyArrival(orderId: string, stage: ArrivalStage, actorId: string) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (!order || order.customer_id === actorId) return;
    await sendToUser(order.customer_id, arrivalPush(stage, order.service_name, orderId));
  });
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

/** Aynı haber Hesabım › Bildirimler listesine ve zile de yazılır; anlık bildirim kaçırılsa da site içinde görünür. */
export function inAppNotificationRow(userId: string, message: PushMessage) {
  const orderId = message.data.orderId;
  return {
    user_id: userId, recipient_user_id: userId, actor_user_id: null, provider_id: null, request_id: null,
    entity_type: "order", entity_id: orderId, type: "order_push", event: "order_push",
    title: message.title.slice(0, 120), body: message.body.slice(0, 400), message: message.body.slice(0, 400),
    metadata: { url: `/orders/${orderId}`, path: message.data.path }, is_read: false,
  };
}

async function sendToUser(userId: string, message: PushMessage, options: { record?: boolean } = {}) {
  const db = createSupabaseServiceRoleClient();
  if (!db) return;
  if (options.record !== false) await db.from("notifications").insert(inAppNotificationRow(userId, message) as never).then(({ error }) => {
    if (error) logWarn("In-app notification insert failed.", { code: error.code });
  });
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

/** Mobil yol → web yolu: sipariş ve mesaj ekranı sitede sipariş sayfasıdır; admin bildirimleri kendi yolunu taşır. */
export function webPathFor(message: PushMessage) {
  const web = message.data.webPath;
  return web && /^\/(admin|provider-dashboard|account|orders)(\/[A-Za-z0-9/_?=&-]*)?$/.test(web) && !web.includes("//") ? web : `/orders/${message.data.orderId}`;
}

export type AdminAlert = { title: string; body: string; path: string; entity?: { type: "provider_application" | "order" | "provider"; id: string }; event?: string };

/** Kurucuya/adminlere haber: Hesabım › Bildirimler (zil) + anlık bildirim (web push / uygulama). SMS yalnızca Netgsm açıksa ayrıca gider. */
export function notifyAdmins(alert: AdminAlert) {
  runLater(async () => {
    const db = createSupabaseServiceRoleClient();
    if (!db) return;
    const { data: admins } = await db.from("profiles").select("id").eq("role", "admin").limit(20);
    const ids = (admins ?? []).map(row => (row as { id: string }).id).filter(Boolean);
    if (!ids.length) return;
    const event = alert.event ?? "admin_alert";
    const rows = ids.map(userId => ({
      user_id: userId, recipient_user_id: userId, actor_user_id: null, provider_id: null, request_id: null,
      entity_type: alert.entity?.type ?? "provider", entity_id: alert.entity?.id ?? null, type: event, event,
      title: alert.title.slice(0, 120), body: alert.body.slice(0, 400), message: alert.body.slice(0, 400),
      metadata: { url: alert.path }, is_read: false,
    }));
    const { error } = await db.from("notifications").insert(rows as never);
    if (error) logWarn("Admin in-app alert insert failed.", { code: error.code });
    const message: PushMessage = { title: alert.title, body: alert.body, data: { orderId: alert.entity?.type === "order" ? alert.entity.id : "", path: "/admin", webPath: alert.path } };
    for (const userId of ids) await sendToUser(userId, message, { record: false });
  });
}

async function hasFinishPhotos(orderId: string) {
  const db = createSupabaseServiceRoleClient();
  if (!db) return false;
  const { count } = await db.from("order_work_photos").select("id", { count: "exact", head: true }).eq("order_id", orderId).eq("phase", "finish");
  return (count ?? 0) > 0;
}

async function orderParties(orderId: string) {
  const db = createSupabaseServiceRoleClient();
  if (!db) return null;
  const { data } = await db.from("commerce_orders").select("customer_id,service_name").eq("id", orderId).maybeSingle();
  return data as { customer_id: string; service_name: string } | null;
}

/** Sipariş durumu değişince müşteriye bildirim (müşterinin kendi yaptığı değişiklik hariç). */
export function notifyOrderStatus(orderId: string, status: string, actorId: string, options: { awaitingCustomer?: boolean } = {}) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (!order || order.customer_id === actorId) return;
    // Usta "bitti" dediğinde durum IN_PROGRESS kalır: müşteriye "iş başladı" değil "onayla" gider.
    const message = options.awaitingCustomer ? awaitingConfirmationPush(order.service_name, orderId, { withPhotos: await hasFinishPhotos(orderId) }) : orderStatusPush(status, order.service_name, orderId);
    if (message) await sendToUser(order.customer_id, message);
  });
}

/** Müşterinin işlemi → ustaya bildirim. Durumdan olay türetilir; ustayı ilgilendirmeyen değişiklikte gönderilmez. */
export function providerEventForStatus(status: string): ProviderEvent | null {
  switch (status) {
    case "CANCELLED": case "REFUND_PENDING": return "cancelled";
    case "DISPUTED": return "disputed";
    case "COMPLETED": return "confirmed";
    default: return null;
  }
}

async function orderProviderUsers(orderId: string) {
  const db = createSupabaseServiceRoleClient();
  if (!db) return null;
  const { data: order } = await db.from("commerce_orders").select("customer_id,provider_id,service_name,starts_at,district_name").eq("id", orderId).maybeSingle();
  if (!order) return null;
  const { data: provider } = await db.from("providers").select("user_id").eq("id", order.provider_id).maybeSingle();
  // İş ekipten birine atandıysa o kişi de haber alır.
  const crew = await (db.from("order_crew_assignments" as never) as unknown as {
    select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { member_id: string; customer_decision?: string } | null }> } };
  }).select("member_id,customer_decision").eq("order_id", orderId).maybeSingle().catch(() => ({ data: null }));
  let crewUser: string | null = null;
  // Yalnızca müşterinin onayladığı üye iş bildirimlerini alır.
  if (crew.data?.member_id && (crew.data.customer_decision ?? "approved") === "approved") {
    const { data: member } = await (db.from("provider_team_members" as never) as unknown as {
      select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { user_id: string | null } | null }> } };
    }).select("user_id").eq("id", crew.data.member_id).maybeSingle().catch(() => ({ data: null }));
    crewUser = member?.user_id ?? null;
  }
  const users = [...new Set([provider?.user_id, crewUser].filter((id): id is string => Boolean(id)))];
  return { order: order as { customer_id: string; service_name: string; starts_at: string; district_name: string }, users };
}

/** Ustaya (ve atanmış ekip üyesine) bildirim. İşlemi yapan kişiye gönderilmez. */
export function notifyProvider(orderId: string, event: ProviderEvent, actorId: string | null = null) {
  runLater(async () => {
    const found = await orderProviderUsers(orderId);
    if (!found) return;
    const message = providerEventPush(event, found.order, orderId);
    for (const userId of found.users) if (userId !== actorId) await sendToUser(userId, message);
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

/** Mesaj yazılınca karşı tarafa bildirim: usta yazdıysa müşteriye, müşteri yazdıysa ustaya. İçerik bildirimde yer almaz. */
/** Usta işi ekibinden birine atadı → müşteri gelecek kişinin adını önceden bilir (TaskRabbit ekip kalıbı). Ad dışında kişisel veri yok. */
export function crewAssignedPush(serviceName: string, memberName: string, providerName: string, orderId: string): PushMessage {
  return { title: "Bu işe kim gelecek?", body: `${shortService(serviceName)} için ${providerName} ekibinden ${memberName} gelmek istiyor. Sipariş sayfasından onayla ya da reddet; kapıda Face ID ile doğrulanır.`, data: { orderId, path: `/siparis/${orderId}` } };
}
/** Usta atamayı kendine geri aldı → müşteri bunu da bilir. */
export function crewUnassignedPush(serviceName: string, providerName: string, orderId: string): PushMessage {
  return { title: "Gelecek kişi değişti", body: `${shortService(serviceName)} için ${providerName} kendisi gelecek.`, data: { orderId, path: `/siparis/${orderId}` } };
}
/** Ekip üyesine: sana iş atandı; ücret bilgisi yok. */
export function crewJobPush(serviceName: string, startsAt: string | null, orderId: string): PushMessage {
  const when = startsAt ? ` · ${clock(startsAt)}` : "";
  return { title: "Sana iş atandı", body: `${shortService(serviceName)}${when}. Kapıda kendi telefonunla Face ID verirsin.`, data: { orderId, path: `/usta-is/${orderId}`, webPath: `/orders/${orderId}` } };
}

export function notifyCrewAssigned(orderId: string, member: { name: string; userId: string | null } | null, actorId: string) {
  runLater(async () => {
    const db = createSupabaseServiceRoleClient();
    if (!db) return;
    const { data: order } = await db.from("commerce_orders").select("customer_id,service_name,provider_name,starts_at").eq("id", orderId).maybeSingle();
    if (!order) return;
    await sendToUser(order.customer_id, member ? crewAssignedPush(order.service_name, member.name, order.provider_name, orderId) : crewUnassignedPush(order.service_name, order.provider_name, orderId));
    // Üye bildirimi müşteri onayından sonra (notifyCrewDecision); onaysız üye işi göremez.
  });
}

/** Müşteri kararı: onaylandı → üyeye "sana iş atandı"; reddedildi → ustaya "kendin git ya da başka üye ata". */
export function crewRejectedPush(serviceName: string, memberName: string, orderId: string): PushMessage {
  return { title: "Müşteri gelecek kişiyi kabul etmedi", body: `${shortService(serviceName)}: müşteri ${memberName} için onay vermedi. İşe kendin git ya da başka bir ekip üyesi ata.`, data: { orderId, path: `/usta-is/${orderId}`, webPath: `/orders/${orderId}` } };
}
export function notifyCrewDecision(orderId: string, decision: "approved" | "rejected", member: { name: string; userId: string | null } | null, actorId: string) {
  runLater(async () => {
    const found = await orderProviderUsers(orderId);
    if (!found || !member) return;
    if (decision === "approved") {
      if (member.userId && member.userId !== actorId) await sendToUser(member.userId, crewJobPush(found.order.service_name, found.order.starts_at, orderId));
      return;
    }
    const message = crewRejectedPush(found.order.service_name, member.name, orderId);
    for (const userId of found.users) if (userId !== actorId && userId !== member.userId) await sendToUser(userId, message);
  });
}

export function notifyExtraProposed(orderId: string, actorId: string) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (!order || order.customer_id === actorId) return;
    await sendToUser(order.customer_id, extraProposedPush(order.service_name, orderId));
  });
}

export function notifyChatMessage(orderId: string, senderId: string) {
  runLater(async () => {
    const order = await orderParties(orderId);
    if (!order || !shouldSendChatPush(`${orderId}:${order.customer_id === senderId ? "p" : "c"}`)) return;
    if (order.customer_id === senderId) { notifyProvider(orderId, "customer_message", senderId); return; }
    await sendToUser(order.customer_id, chatPush(order.service_name, orderId));
  });
}

export type DueReminder = { order_id: string; customer_id: string; provider_user_id: string | null; crew_user_id: string | null; service_name: string; district_name: string | null; starts_at: string };

const clock = (startsAt: string) => {
  const date = new Date(startsAt);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" }).format(date) : "";
};

/** Randevudan ~1 saat önce müşteriye: saat ve canlı takip; adres/ad yazmaz. */
export function customerReminderPush(reminder: Pick<DueReminder, "order_id" | "service_name" | "starts_at">): PushMessage {
  const at = clock(reminder.starts_at);
  return { title: "Randevuna 1 saat kaldı", body: `${shortService(reminder.service_name)}${at ? ` · ${at}` : ""}. Ustan yola çıkınca canlı konumunu buradan izlersin.`, data: { orderId: reminder.order_id, path: `/siparis/${reminder.order_id}` } };
}

/** Randevudan ~1 saat önce ustaya (ve atanan ekip üyesine): yola çıkmadan Face ID hatırlatması. */
export function providerReminderPush(reminder: Pick<DueReminder, "order_id" | "service_name" | "starts_at" | "district_name">): PushMessage {
  const slot = [clock(reminder.starts_at), reminder.district_name?.slice(0, 24)].filter(Boolean).join(" · ");
  return { title: "1 saat sonra işin var", body: `${shortService(reminder.service_name)}${slot ? ` · ${slot}` : ""}. Yola çıkmadan Face ID ile doğrula.`, data: { orderId: reminder.order_id, path: `/usta-is/${reminder.order_id}` } };
}

/** Zamanlayıcıdan gelen hatırlatmalar: veritabanı her siparişi bir kez verir; burada iki tarafa gönderilir. */
export async function sendAppointmentReminders(rows: DueReminder[]) {
  let sent = 0;
  for (const row of rows) {
    await sendToUser(row.customer_id, customerReminderPush(row)).catch(() => undefined);
    const message = providerReminderPush(row);
    for (const userId of new Set([row.provider_user_id, row.crew_user_id].filter((id): id is string => Boolean(id)))) await sendToUser(userId, message).catch(() => undefined);
    sent += 1;
  }
  return sent;
}

export type DueMaintenanceReminder = { order_id: string; user_id: string; service_name: string; provider_id: string };
/** FUWU Home: bakım zamanı hatırlatması; aynı hizmeti yeniden almaya götürür. */
export function maintenancePush(serviceName: string, orderId: string): PushMessage {
  return { title: "Bakım zamanı geldi", body: `${shortService(serviceName)} için ayarladığın hatırlatma: aynı ustadan ya da başka ustadan yeniden alabilirsin.`, data: { orderId, path: `/siparis/${orderId}` } };
}
export async function sendMaintenanceReminders(rows: DueMaintenanceReminder[]) {
  let sent = 0;
  for (const row of rows) { await sendToUser(row.user_id, maintenancePush(row.service_name, row.order_id)).catch(() => undefined); sent += 1; }
  return sent;
}
