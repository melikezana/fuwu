import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from "@simplewebauthn/browser";

// Tarayıcı tarafı: Face ID / parmak izi penceresini açar, sonucu sunucuya doğrulatır.
/** member: cihaz bir ekip üyesine aitse üyenin adı; own: cihaz isteği yapan kişiye mi ait. */
export type FaceDevice = { id: string; label: string; created_at: string; last_used_at: string | null; device_type: string | null; member?: string | null; own?: boolean };

export async function faceSupported() {
  if (typeof window === "undefined" || !browserSupportsWebAuthn()) return false;
  return platformAuthenticatorIsAvailable().catch(() => false);
}

function friendly(error: unknown) {
  const name = error && typeof error === "object" && "name" in error ? String((error as { name: unknown }).name) : "";
  if (name === "NotAllowedError" || name === "AbortError") return "Face ID / parmak izi onayı iptal edildi veya süresi doldu. Tekrar dene.";
  if (name === "InvalidStateError") return "Bu cihaz profilinde zaten kayıtlı.";
  if (name === "NotSupportedError" || name === "SecurityError") return "Bu cihaz veya tarayıcı Face ID / parmak izi doğrulamasını desteklemiyor.";
  return error instanceof Error && error.message ? error.message : "İşlem tamamlanamadı. Tekrar dene.";
}

async function call<T>(url: string, body: object, method = "POST"): Promise<T> {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.message || "İşlem tamamlanamadı. Tekrar dene."); (error as Error & { code?: string }).code = data.error; throw error; }
  return data as T;
}

export async function addThisDevice(label: string): Promise<FaceDevice> {
  const { options } = await call<{ options: Parameters<typeof startRegistration>[0]["optionsJSON"] }>("/api/provider/passkeys", { step: "options", label });
  let response;
  try { response = await startRegistration({ optionsJSON: options }); } catch (error) { throw new Error(friendly(error)); }
  return (await call<{ device: FaceDevice }>("/api/provider/passkeys", { step: "verify", label, response })).device;
}

export async function removeDevice(id: string) {
  await call("/api/provider/passkeys", { id }, "DELETE");
}

/** İşe başlamadan önce: kayıtlı cihazlardan biriyle Face ID / parmak izi onayı. */
export async function verifyFaceForOrder(orderId: string) {
  const { options } = await call<{ options: Parameters<typeof startAuthentication>[0]["optionsJSON"] }>(`/api/commerce/orders/${orderId}/face`, { step: "options" });
  let response;
  try { response = await startAuthentication({ optionsJSON: options }); } catch (error) { throw new Error(friendly(error)); }
  return call<{ verified: true; device: string; valid_until: string }>(`/api/commerce/orders/${orderId}/face`, { step: "verify", response });
}

/** Yedek yol: az önce e-posta koduyla yeniden giriş yapıldıysa sunucu bunu cihaz onayı olarak yazar. */
/** Yedek yol niyeti: kod gönderilmeden önce sunucuya "bu sipariş için e-posta doğrulaması yapacağım" denir. */
export async function startEmailReauth(orderId: string) {
  return call<{ intent: string; purpose: string; expires_at: string }>(`/api/commerce/orders/${orderId}/face`, { step: "email-intent" });
}

export async function verifyFaceByEmail(orderId: string) {
  return call<{ verified: true; device: string; valid_until: string }>(`/api/commerce/orders/${orderId}/face`, { step: "email" });
}

/** Bu sipariş için az önce (10 dk içinde) verilmiş, henüz kullanılmamış bir Face ID onayı var mı? */
export async function currentFaceForOrder(orderId: string): Promise<{ device: string; valid_until: string } | null> {
  try {
    const response = await fetch(`/api/commerce/orders/${orderId}/face`, { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) return null;
    const data = (await response.json()) as { verified?: boolean; device?: string; valid_until?: string };
    return data.verified && data.device && data.valid_until ? { device: data.device, valid_until: data.valid_until } : null;
  } catch { return null; }
}
