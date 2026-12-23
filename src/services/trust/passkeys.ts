import { randomBytes } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getRequestOrigin } from "@/lib/security/safeRedirect";

// Usta Face ID / parmak izi (WebAuthn passkey). Biyometrik veri cihazdan çıkmaz; burada yalnızca açık anahtar ve imza doğrulanır.
// Tüm okuma/yazma service_role ile yapılır: istemci bu tablolara doğrudan erişemez (RLS server-only).

export class PasskeyError extends Error {
  constructor(public code: "provider_required" | "passkey_missing" | "passkey_failed" | "passkey_expired" | "transition_forbidden" | "invalid_selection" | "service_unavailable") {
    super(code);
  }
}

export type PasskeyDevice = { id: string; label: string; created_at: string; last_used_at: string | null; device_type: string | null; member: string | null; own: boolean };

const CHALLENGE_TTL_MS = 5 * 60_000;

type Purpose = "register" | "start" | "depart";
// Yola çıkış (CONFIRMED → yolda) ve kapıda başlangıç (yolda → işte) aynı Face ID akışını kullanır; amaç sipariş durumundan çıkar.
const ORDER_STEP = {
  CONFIRMED: { purpose: "depart", table: "order_depart_verifications", action: "trust.face.depart" },
  PROVIDER_ON_THE_WAY: { purpose: "start", table: "order_start_verifications", action: "trust.face.verified" },
} as const;
type OrderStep = (typeof ORDER_STEP)[keyof typeof ORDER_STEP];

function db() {
  const client = createSupabaseServiceRoleClient();
  if (!client) throw new PasskeyError("service_unavailable");
  return client;
}

/** RP kimliği alan adının kendisi (www. olmadan): fuwu.com.tr ve www.fuwu.com.tr aynı cihaz kaydını kullanır. */
export function relyingParty(request: { url: string; headers: Headers }) {
  const origin = getRequestOrigin(request);
  const host = new URL(origin).hostname;
  return { origin, rpID: host.replace(/^www\./, ""), rpName: "FUWU Hizmet" };
}

export function cleanLabel(value: unknown) {
  if (typeof value !== "string") return null;
  const label = value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  return label.length >= 2 && label.length <= 60 ? label : null;
}

/**
 * Cihaz sahibi: usta profilinin sahibi ya da o profilin ekibinde etkin bir üye (çırak/kalfa).
 * Üyenin cihazları kendi adıyla (member_id) kaydedilir; usta tüm ekibin cihazlarını görür ve kaldırabilir.
 */
type Actor = { providerId: string; providerName: string; memberId: string | null; memberName: string | null };
type KeyRow = { id: string; credential_id: string; public_key: string; counter: number; transports: NonNullable<Parameters<typeof generateAuthenticationOptions>[0]["allowCredentials"]>[number]["transports"]; label: string; created_at: string; last_used_at: string | null; device_type: string | null; member_id: string | null };

async function actorFor(userId: string): Promise<Actor> {
  const client = db();
  const { data: own, error } = await client.from("providers").select("id,name").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (own) return { providerId: own.id, providerName: own.name, memberId: null, memberName: null };
  const { data: member, error: memberError } = await client.from("provider_team_members" as never).select("id,display_name,provider_id").eq("user_id" as never, userId as never).eq("status" as never, "active" as never).maybeSingle();
  if (memberError) throw new PasskeyError("service_unavailable");
  const row = member as { id: string; display_name: string; provider_id: string } | null;
  if (!row) throw new PasskeyError("provider_required");
  const { data: provider } = await client.from("providers").select("name").eq("id", row.provider_id).maybeSingle();
  return { providerId: row.provider_id, providerName: provider?.name ?? "FUWU", memberId: row.id, memberName: row.display_name };
}

async function activeKeys(providerId: string, memberId?: string | null): Promise<KeyRow[]> {
  let query = db().from("provider_passkeys").select("id,credential_id,public_key,counter,transports,label,created_at,last_used_at,device_type,member_id" as "*").eq("provider_id", providerId).is("revoked_at", null);
  if (memberId !== undefined) query = memberId === null ? query.is("member_id" as never, null) : query.eq("member_id" as never, memberId as never);
  const { data, error } = await query.order("created_at");
  if (error) throw new PasskeyError("service_unavailable");
  return (data ?? []) as unknown as KeyRow[];
}

async function memberNames(providerId: string) {
  const { data } = await db().from("provider_team_members" as never).select("id,display_name").eq("provider_id" as never, providerId as never);
  return new Map(((data ?? []) as { id: string; display_name: string }[]).map(m => [m.id, m.display_name]));
}

async function saveChallenge(row: { user_id: string; provider_id: string; purpose: Purpose; order_id: string | null; challenge: string }) {
  const client = db();
  // Süresi dolmuş sınamaları temizle; kullanıcı başına tek açık sınama yeterli.
  await client.from("webauthn_challenges").delete().eq("user_id", row.user_id).lt("expires_at", new Date().toISOString());
  await client.from("webauthn_challenges").delete().eq("user_id", row.user_id).not("used_at", "is", null);
  const { error } = await client.from("webauthn_challenges").insert({ ...row, expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString() });
  if (error) throw new PasskeyError("service_unavailable");
}

/** En son açılan, süresi dolmamış sınamayı tek seferlik olarak tüketir (tekrar oynatmaya karşı koşullu güncelleme). */
async function consumeChallenge(userId: string, purpose: Purpose, orderId: string | null) {
  const client = db();
  let query = client.from("webauthn_challenges").select("id,challenge,provider_id,expires_at").eq("user_id", userId).eq("purpose", purpose).is("used_at", null).order("created_at", { ascending: false }).limit(1);
  query = orderId ? query.eq("order_id", orderId) : query.is("order_id", null);
  const { data, error } = await query.maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!data || Date.parse(data.expires_at) <= Date.now()) throw new PasskeyError("passkey_expired");
  const { data: used, error: useError } = await client.from("webauthn_challenges").update({ used_at: new Date().toISOString() }).eq("id", data.id).is("used_at", null).select("id").maybeSingle();
  if (useError) throw new PasskeyError("service_unavailable");
  if (!used) throw new PasskeyError("passkey_expired");
  return data as { id: string; challenge: string; provider_id: string };
}

async function audit(userId: string, entityType: "provider" | "order", entityId: string, action: string, metadata: Record<string, string | number | null>) {
  await db().from("audit_logs").insert({ actor_user_id: userId, entity_type: entityType, entity_id: entityId, action, metadata });
}

export async function listDevices(userId: string): Promise<PasskeyDevice[]> {
  const actor = await actorFor(userId);
  // Usta ekibin tüm cihazlarını, ekip üyesi yalnızca kendi cihazlarını görür.
  const keys = await activeKeys(actor.providerId, actor.memberId ?? undefined);
  const names = actor.memberId ? new Map<string, string>() : await memberNames(actor.providerId);
  return keys.map(({ id, label, created_at, last_used_at, device_type, member_id }) => ({
    id, label, created_at, last_used_at, device_type,
    member: member_id ? (actor.memberId ? actor.memberName : names.get(member_id) ?? null) : null,
    own: (member_id ?? null) === actor.memberId,
  }));
}

export async function registrationOptions(request: Request, userId: string, label: string) {
  const actor = await actorFor(userId);
  const all = await activeKeys(actor.providerId);
  const mine = all.filter(k => (k.member_id ?? null) === actor.memberId);
  if (all.length >= 30 || mine.length >= (actor.memberId ? 3 : 10)) throw new PasskeyError("invalid_selection");
  const { rpID, rpName } = relyingParty(request);
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    // Kullanıcı kimliği kişi başına sabit (usta: profil, üye: üyelik): bir cihazda tekrar kayıt eskisinin yerine geçer.
    userID: new TextEncoder().encode(actor.memberId ?? actor.providerId),
    userName: `${actor.providerName} · ${actor.memberName ?? label}`.slice(0, 64),
    userDisplayName: actor.memberName ?? label,
    attestationType: "none",
    excludeCredentials: mine.map(k => ({ id: k.credential_id, transports: k.transports })),
    // Cihazın kendi doğrulayıcısı (Face ID, Touch ID, parmak izi); kullanıcı doğrulaması zorunlu.
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
    challenge: randomBytes(32),
  });
  await saveChallenge({ user_id: userId, provider_id: actor.providerId, purpose: "register", order_id: null, challenge: options.challenge });
  return options;
}

export async function registerDevice(request: Request, userId: string, label: string, response: RegistrationResponseJSON) {
  const challenge = await consumeChallenge(userId, "register", null);
  const actor = await actorFor(userId);
  if (actor.providerId !== challenge.provider_id) throw new PasskeyError("passkey_expired");
  const { origin, rpID } = relyingParty(request);
  let result;
  try {
    result = await verifyRegistrationResponse({ response, expectedChallenge: challenge.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
  } catch { throw new PasskeyError("passkey_failed"); }
  if (!result.verified) throw new PasskeyError("passkey_failed");
  const { credential, credentialDeviceType } = result.registrationInfo;
  const { data, error } = await db().from("provider_passkeys").insert({
    provider_id: actor.providerId,
    member_id: actor.memberId,
    credential_id: credential.id,
    public_key: isoBase64URL.fromBuffer(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports ?? [],
    device_type: credentialDeviceType,
    label,
    created_by: userId,
  } as never).select("id,label,created_at,last_used_at,device_type").single();
  if (error) throw new PasskeyError(error.code === "23505" ? "invalid_selection" : "service_unavailable");
  await audit(userId, "provider", actor.providerId, "trust.passkey.added", { label, member: actor.memberName });
  const row = data as unknown as Omit<PasskeyDevice, "member" | "own">;
  return { ...row, member: actor.memberName, own: true } satisfies PasskeyDevice;
}

export async function revokeDevice(userId: string, id: string) {
  const actor = await actorFor(userId);
  let query = db().from("provider_passkeys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("provider_id", actor.providerId).is("revoked_at", null);
  // Ekip üyesi yalnızca kendi cihazını kaldırabilir; usta ekibin tüm cihazlarını.
  if (actor.memberId) query = query.eq("member_id" as never, actor.memberId as never);
  const { data, error } = await query.select("label").maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!data) throw new PasskeyError("invalid_selection");
  await audit(userId, "provider", actor.providerId, "trust.passkey.revoked", { label: data.label });
}

/**
 * Yola çıkış ve işe başlama onayını kim, hangi cihazla verebilir?
 * - Usta profili sahibi: iş kimseye atanmamışsa profildeki herhangi bir cihaz.
 * - İş bir ekip üyesine atanmışsa yalnızca o üye, yalnızca kendi cihazıyla (kapıdaki kişi = atanan kişi).
 */
async function startableOrder(userId: string, orderId: string) {
  const client = db();
  const { data: order, error } = await client.from("commerce_orders").select("id,provider_id,customer_id,status").eq("id", orderId).maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  const step = order ? ORDER_STEP[order.status as keyof typeof ORDER_STEP] : undefined;
  if (!order || order.customer_id === userId || !step) throw new PasskeyError("transition_forbidden");
  const { data: assigned, error: assignError } = await client.from("order_crew_assignments" as never).select("member_id").eq("order_id" as never, orderId as never).maybeSingle();
  if (assignError) throw new PasskeyError("service_unavailable");
  const memberId = (assigned as { member_id: string } | null)?.member_id ?? null;
  const actor = await actorFor(userId).catch(() => null);
  if (!actor || actor.providerId !== order.provider_id) throw new PasskeyError("transition_forbidden");
  if (actor.memberId && actor.memberId !== memberId) throw new PasskeyError("transition_forbidden");
  const keys = await activeKeys(order.provider_id, memberId ?? undefined);
  return { providerId: order.provider_id as string, keys, step: step as OrderStep };
}

export async function startOptions(request: Request, userId: string, orderId: string) {
  const { providerId, keys, step } = await startableOrder(userId, orderId);
  if (!keys.length) throw new PasskeyError("passkey_missing");
  const { rpID } = relyingParty(request);
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: keys.map(k => ({ id: k.credential_id, transports: k.transports })),
    userVerification: "required",
    challenge: randomBytes(32),
  });
  await saveChallenge({ user_id: userId, provider_id: providerId, purpose: step.purpose, order_id: orderId, challenge: options.challenge });
  return options;
}

/** İzin verilen cihazlardan birinin imzası geçerliyse yola çıkış ya da işe başlama onayı (10 dk) yazılır. */
export async function verifyStart(request: Request, userId: string, orderId: string, response: AuthenticationResponseJSON) {
  const { providerId, keys, step } = await startableOrder(userId, orderId);
  const challenge = await consumeChallenge(userId, step.purpose, orderId);
  if (providerId !== challenge.provider_id) throw new PasskeyError("passkey_expired");
  const key = keys.find(k => k.credential_id === response?.id);
  if (!key) throw new PasskeyError("passkey_failed");
  const { origin, rpID } = relyingParty(request);
  let result;
  try {
    result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: { id: key.credential_id, publicKey: isoBase64URL.toBuffer(key.public_key), counter: Number(key.counter), transports: key.transports },
      requireUserVerification: true,
    });
  } catch { throw new PasskeyError("passkey_failed"); }
  if (!result.verified || !result.authenticationInfo.userVerified) throw new PasskeyError("passkey_failed");
  const now = new Date().toISOString();
  const client = db();
  const { error: keyError } = await client.from("provider_passkeys").update({ counter: result.authenticationInfo.newCounter, last_used_at: now }).eq("id", key.id);
  // Yöntem değişince method/user_id da güncellenir: önceki satır e-posta yoluysa passkey'e döner (güven denetimi I-03).
  const { error } = await client.from(step.table as "order_start_verifications").upsert({ order_id: orderId, passkey_id: key.id, method: "passkey", user_id: userId, verified_at: now, consumed_at: null } as never, { onConflict: "order_id" });
  if (keyError || error) throw new PasskeyError("service_unavailable");
  await audit(userId, "order", orderId, step.action, { device: key.label });
  return { verified: true as const, purpose: step.purpose, device: key.label, valid_until: new Date(Date.now() + 10 * 60_000).toISOString() };
}

/**
 * Bu sipariş için kullanılmamış, 10 dakikadan yeni bir Face ID onayı var mı?
 * Sayfa yenilense ya da onay az önce telefonda verilmiş olsa da usta yeniden doğrulamak zorunda kalmaz.
 */
export async function currentStartVerification(userId: string, orderId: string) {
  const { keys, step } = await startableOrder(userId, orderId);
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data, error } = await db().from(step.table as "order_start_verifications").select("verified_at,passkey_id,method,user_id" as "verified_at,passkey_id").eq("order_id", orderId).is("consumed_at", null).gt("verified_at", since).maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!data) return { verified: false as const, purpose: step.purpose };
  const row = data as unknown as { verified_at: string; passkey_id: string | null; method?: string; user_id?: string | null };
  if (row.method === "email") {
    if (row.user_id !== userId) return { verified: false as const, purpose: step.purpose };
    return { verified: true as const, purpose: step.purpose, device: EMAIL_DEVICE_LABEL, valid_until: new Date(Date.parse(row.verified_at) + 10 * 60_000).toISOString() };
  }
  const key = keys.find(k => k.id === row.passkey_id);
  if (!key) return { verified: false as const, purpose: step.purpose };
  return { verified: true as const, purpose: step.purpose, device: key.label, valid_until: new Date(Date.parse(row.verified_at) + 10 * 60_000).toISOString() };
}

export const EMAIL_DEVICE_LABEL = "E-posta kodu (yedek yol)";
/** Yedek yolda yeniden giriş bu kadar taze olmalı. */
const EMAIL_REAUTH_WINDOW_MS = 3 * 60_000;

/**
 * Yedek cihaz onayı: passkey desteklemeyen telefon/tarayıcıda usta e-postasındaki 6 haneli kodla yeniden giriş yapar;
 * sunucu auth.users.last_sign_in_at'ın son 3 dakikada olduğunu doğrular ve onayı method='email' ile yazar.
 * Kim: ustanın kendisi ya da işe atanan ekip üyesi (startableOrder aynı kuralı uygular). Denetim kaydı ayrı eylemle tutulur.
 */
/**
 * Yedek yol niyeti: kod gönderilmeden ÖNCE kaydedilir; sipariş + amaç + kullanıcıya bağlıdır, 10 dk geçerli, tek kullanımlık.
 * Böylece "az önce herhangi bir sebeple giriş yapmış olmak" tek başına cihaz onayı sayılmaz (güven denetimi I-01).
 */
export async function createEmailReauthIntent(userId: string, orderId: string) {
  const { step } = await startableOrder(userId, orderId);
  const client = db();
  await client.from("trust_reauth_intents" as never).delete().eq("user_id" as never, userId as never).is("consumed_at" as never, null as never).lt("expires_at" as never, new Date().toISOString() as never);
  const { data, error } = await client.from("trust_reauth_intents" as never).insert({ user_id: userId, order_id: orderId, purpose: step.purpose } as never).select("id,expires_at").single();
  if (error || !data) throw new PasskeyError("service_unavailable");
  const row = data as unknown as { id: string; expires_at: string };
  await audit(userId, "order", orderId, `${step.action}.email_intent`, { intent: row.id });
  return { intent: row.id, purpose: step.purpose, expires_at: row.expires_at };
}

export async function verifyStartByEmail(userId: string, orderId: string) {
  const { step } = await startableOrder(userId, orderId);
  const client = db();
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error || !data.user) throw new PasskeyError("service_unavailable");
  const lastSignIn = data.user.last_sign_in_at ? Date.parse(data.user.last_sign_in_at) : 0;
  if (!lastSignIn || Date.now() - lastSignIn > EMAIL_REAUTH_WINDOW_MS) throw new PasskeyError("passkey_expired");
  // Niyet: aynı kullanıcı + sipariş + amaç, süresi dolmamış, tüketilmemiş; yeniden giriş niyetten SONRA olmalı.
  const { data: intent } = await client.from("trust_reauth_intents" as never).select("id,created_at").eq("user_id" as never, userId as never).eq("order_id" as never, orderId as never).eq("purpose" as never, step.purpose as never).is("consumed_at" as never, null as never).gt("expires_at" as never, new Date().toISOString() as never).order("created_at" as never, { ascending: false }).limit(1).maybeSingle();
  const intentRow = intent as unknown as { id: string; created_at: string } | null;
  if (!intentRow || lastSignIn < Date.parse(intentRow.created_at) - 5_000) throw new PasskeyError("passkey_expired");
  const { data: consumed } = await client.from("trust_reauth_intents" as never).update({ consumed_at: new Date().toISOString() } as never).eq("id" as never, intentRow.id as never).is("consumed_at" as never, null as never).select("id").maybeSingle();
  if (!consumed) throw new PasskeyError("passkey_expired");
  const now = new Date().toISOString();
  const { error: writeError } = await client.from(step.table as "order_start_verifications").upsert({ order_id: orderId, passkey_id: null, method: "email", user_id: userId, verified_at: now, consumed_at: null } as never, { onConflict: "order_id" });
  if (writeError) throw new PasskeyError("service_unavailable");
  await audit(userId, "order", orderId, `${step.action}.email`, { device: EMAIL_DEVICE_LABEL, intent: intentRow.id });
  return { verified: true as const, purpose: step.purpose, device: EMAIL_DEVICE_LABEL, valid_until: new Date(Date.now() + 10 * 60_000).toISOString() };
}
