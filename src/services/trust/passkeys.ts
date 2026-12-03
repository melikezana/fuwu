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

export type PasskeyDevice = { id: string; label: string; created_at: string; last_used_at: string | null; device_type: string | null };

const CHALLENGE_TTL_MS = 5 * 60_000;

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

async function providerFor(userId: string) {
  const { data, error } = await db().from("providers").select("id,name").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!data) throw new PasskeyError("provider_required");
  return data as { id: string; name: string };
}

async function activeKeys(providerId: string) {
  const { data, error } = await db().from("provider_passkeys").select("id,credential_id,public_key,counter,transports,label,created_at,last_used_at,device_type").eq("provider_id", providerId).is("revoked_at", null).order("created_at");
  if (error) throw new PasskeyError("service_unavailable");
  return data ?? [];
}

async function saveChallenge(row: { user_id: string; provider_id: string; purpose: "register" | "start"; order_id: string | null; challenge: string }) {
  const client = db();
  // Süresi dolmuş sınamaları temizle; kullanıcı başına tek açık sınama yeterli.
  await client.from("webauthn_challenges").delete().eq("user_id", row.user_id).lt("expires_at", new Date().toISOString());
  await client.from("webauthn_challenges").delete().eq("user_id", row.user_id).not("used_at", "is", null);
  const { error } = await client.from("webauthn_challenges").insert({ ...row, expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString() });
  if (error) throw new PasskeyError("service_unavailable");
}

/** En son açılan, süresi dolmamış sınamayı tek seferlik olarak tüketir (tekrar oynatmaya karşı koşullu güncelleme). */
async function consumeChallenge(userId: string, purpose: "register" | "start", orderId: string | null) {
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
  const provider = await providerFor(userId);
  return (await activeKeys(provider.id)).map(({ id, label, created_at, last_used_at, device_type }) => ({ id, label, created_at, last_used_at, device_type }));
}

export async function registrationOptions(request: Request, userId: string, label: string) {
  const provider = await providerFor(userId);
  const keys = await activeKeys(provider.id);
  if (keys.length >= 10) throw new PasskeyError("invalid_selection");
  const { rpID, rpName } = relyingParty(request);
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    // Aynı usta profili için kullanıcı kimliği sabit: bir cihazda tekrar kayıt eskisinin yerine geçer.
    userID: new TextEncoder().encode(provider.id),
    userName: `${provider.name} · ${label}`.slice(0, 64),
    userDisplayName: label,
    attestationType: "none",
    excludeCredentials: keys.map(k => ({ id: k.credential_id, transports: k.transports })),
    // Cihazın kendi doğrulayıcısı (Face ID, Touch ID, parmak izi); kullanıcı doğrulaması zorunlu.
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
    challenge: randomBytes(32),
  });
  await saveChallenge({ user_id: userId, provider_id: provider.id, purpose: "register", order_id: null, challenge: options.challenge });
  return options;
}

export async function registerDevice(request: Request, userId: string, label: string, response: RegistrationResponseJSON) {
  const challenge = await consumeChallenge(userId, "register", null);
  const provider = await providerFor(userId);
  if (provider.id !== challenge.provider_id) throw new PasskeyError("passkey_expired");
  const { origin, rpID } = relyingParty(request);
  let result;
  try {
    result = await verifyRegistrationResponse({ response, expectedChallenge: challenge.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
  } catch { throw new PasskeyError("passkey_failed"); }
  if (!result.verified) throw new PasskeyError("passkey_failed");
  const { credential, credentialDeviceType } = result.registrationInfo;
  const { data, error } = await db().from("provider_passkeys").insert({
    provider_id: provider.id,
    credential_id: credential.id,
    public_key: isoBase64URL.fromBuffer(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports ?? [],
    device_type: credentialDeviceType,
    label,
    created_by: userId,
  }).select("id,label,created_at,last_used_at,device_type").single();
  if (error) throw new PasskeyError(error.code === "23505" ? "invalid_selection" : "service_unavailable");
  await audit(userId, "provider", provider.id, "trust.passkey.added", { label });
  return data as PasskeyDevice;
}

export async function revokeDevice(userId: string, id: string) {
  const provider = await providerFor(userId);
  const { data, error } = await db().from("provider_passkeys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("provider_id", provider.id).is("revoked_at", null).select("label").maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!data) throw new PasskeyError("invalid_selection");
  await audit(userId, "provider", provider.id, "trust.passkey.revoked", { label: data.label });
}

async function startableOrder(userId: string, orderId: string) {
  const provider = await providerFor(userId);
  const { data: order, error } = await db().from("commerce_orders").select("id,provider_id,customer_id,status").eq("id", orderId).maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!order || order.provider_id !== provider.id || order.customer_id === userId) throw new PasskeyError("transition_forbidden");
  if (order.status !== "PROVIDER_ON_THE_WAY") throw new PasskeyError("transition_forbidden");
  return provider;
}

export async function startOptions(request: Request, userId: string, orderId: string) {
  const provider = await startableOrder(userId, orderId);
  const keys = await activeKeys(provider.id);
  if (!keys.length) throw new PasskeyError("passkey_missing");
  const { rpID } = relyingParty(request);
  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: keys.map(k => ({ id: k.credential_id, transports: k.transports })),
    userVerification: "required",
    challenge: randomBytes(32),
  });
  await saveChallenge({ user_id: userId, provider_id: provider.id, purpose: "start", order_id: orderId, challenge: options.challenge });
  return options;
}

/** Profildeki herhangi bir aktif cihazın imzası geçerliyse işe başlama onayı (10 dk) yazılır. */
export async function verifyStart(request: Request, userId: string, orderId: string, response: AuthenticationResponseJSON) {
  const challenge = await consumeChallenge(userId, "start", orderId);
  const provider = await startableOrder(userId, orderId);
  if (provider.id !== challenge.provider_id) throw new PasskeyError("passkey_expired");
  const key = (await activeKeys(provider.id)).find(k => k.credential_id === response?.id);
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
  const { error } = await client.from("order_start_verifications").upsert({ order_id: orderId, passkey_id: key.id, verified_at: now, consumed_at: null }, { onConflict: "order_id" });
  if (keyError || error) throw new PasskeyError("service_unavailable");
  await audit(userId, "order", orderId, "trust.face.verified", { device: key.label });
  return { verified: true as const, device: key.label, valid_until: new Date(Date.now() + 10 * 60_000).toISOString() };
}

/**
 * Bu sipariş için kullanılmamış, 10 dakikadan yeni bir Face ID onayı var mı?
 * Sayfa yenilense ya da onay az önce telefonda verilmiş olsa da usta yeniden doğrulamak zorunda kalmaz.
 */
export async function currentStartVerification(userId: string, orderId: string) {
  const provider = await startableOrder(userId, orderId);
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data, error } = await db().from("order_start_verifications").select("verified_at,passkey_id").eq("order_id", orderId).is("consumed_at", null).gt("verified_at", since).maybeSingle();
  if (error) throw new PasskeyError("service_unavailable");
  if (!data) return { verified: false as const };
  const key = (await activeKeys(provider.id)).find(k => k.id === data.passkey_id);
  if (!key) return { verified: false as const };
  return { verified: true as const, device: key.label, valid_until: new Date(Date.parse(data.verified_at) + 10 * 60_000).toISOString() };
}
