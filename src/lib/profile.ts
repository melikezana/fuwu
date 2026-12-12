import { api } from "@/lib/api";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase";

/**
 * Telefonla hesap (Martı TAG mantığı): numara + SMS kodu = hesap; ilk girişte yalnızca ad soyad sorulur.
 * Kurallar sitedekiyle aynı (fuwu/src/lib/account/consent.ts) ve veritabanında da denetlenir.
 */
export const ACCOUNT_TERMS_VERSION = "hesap-2026-12";

export type ProfileState = { full_name: string | null; phone: string | null; phone_verified: boolean; role: string; marketing: boolean; needs_name: boolean };

const source = () => (Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web");

/** Yalnızca Türkiye cep numarası: 5XXXXXXXXX → +905XXXXXXXXX. */
export function normalizeTrMobile(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0090")) digits = digits.slice(2);
  if (digits.startsWith("90") && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return /^5\d{9}$/.test(digits) ? `+90${digits}` : null;
}

/** Yazarken biçimler: 5XX XXX XX XX (en fazla 10 hane, baştaki 0/90 atılır). */
export function formatTrMobileInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length > 10) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  return [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)].filter(Boolean).join(" ");
}

/** +905321234567 → +90 532 123 45 67 */
export function displayPhone(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (/^905\d{9}$/.test(digits)) return `+90 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}`;
  return value ? (value.startsWith("+") ? value : `+${value}`) : "";
}

const FORBIDDEN = /[0-9<>{}[\]@#$%^&*=+_|\\/~`"!?;:]/;
export function cleanFullName(value: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = value.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (name.length < 2) return { ok: false, error: "Adını ve soyadını yaz." };
  if (name.length > 80) return { ok: false, error: "Ad soyad en fazla 80 karakter olabilir." };
  if (FORBIDDEN.test(name)) return { ok: false, error: "Ad soyadda rakam ya da özel işaret olmamalı." };
  return { ok: true, name };
}

/** Oturum sahibinin hesap durumu. Veritabanı güncellemesi yoksa null: akış hiçbir zaman burada takılmaz. */
export async function fetchProfileState(): Promise<ProfileState | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("account_profile_state");
  return error || !data ? null : (data as ProfileState);
}

const rpcErrors: Record<string, string> = {
  invalid_name: "Ad soyadda rakam ya da özel işaret olmamalı.",
  invalid_request: "Bilgiler kaydedilemedi. Tekrar dene.",
  rate_limited: "Çok sık deneme yapıldı. Biraz sonra tekrar dene.",
};

export async function completeProfile(fullName: string, marketing: boolean): Promise<string | null> {
  if (!supabase) return rpcErrors.invalid_request;
  const { data, error } = await supabase.rpc("account_complete_profile", { p_full_name: fullName, p_marketing: marketing, p_terms_version: ACCOUNT_TERMS_VERSION, p_source: source() });
  const result = data as { ok?: boolean; error?: string } | null;
  if (error || !result?.ok) return rpcErrors[result?.error ?? ""] ?? rpcErrors.invalid_request;
  // Oturum nesnesindeki ad da güncellensin (ekranlar user_metadata'dan okuyabilir).
  await supabase.auth.updateUser({ data: { full_name: fullName } }).catch(() => undefined);
  return null;
}

export async function setMarketing(granted: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("account_set_marketing", { p_granted: granted, p_source: source() });
  return !error && Boolean((data as { ok?: boolean } | null)?.ok);
}

type AuthError = { code?: string; status?: number; message?: string } | null | undefined;

/** Supabase giriş hatalarını kullanıcının ne yapacağını söyleyen cümlelere çevirir. */
export function authErrorText(error: AuthError, stage: "send" | "verify" | "link"): { text: string; smsDown?: boolean } {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (code.startsWith("over_sms_send_rate_limit") || code === "over_request_rate_limit" || error?.status === 429) return { text: "Çok sık kod istendi. Bir dakika bekleyip tekrar dene." };
  if (code === "otp_expired") return { text: "Kodun süresi doldu. Yeni kod iste." };
  if (stage === "verify" && (code === "invalid_credentials" || /token|otp|invalid/i.test(message))) return { text: "Kod hatalı. Telefonuna gelen 6 haneli kodu kontrol et." };
  if (code === "phone_exists" || /already.*registered/i.test(message)) return { text: "Bu numara başka bir FUWU hesabına bağlı. Çıkış yapıp numaranla giriş yapabilirsin." };
  if (code === "phone_provider_disabled" || code === "sms_send_failed" || /provider|not enabled|unsupported phone/i.test(message) || (error?.status ?? 0) >= 500) {
    return { text: "SMS şu anda gönderilemiyor. E-postayla devam edebilir ya da biraz sonra tekrar deneyebilirsin.", smsDown: true };
  }
  return { text: stage === "verify" ? "Kod doğrulanamadı. Tekrar dene." : "Kod gönderilemedi. İnternet bağlantını kontrol edip tekrar dene." };
}

/** SMS sağlayıcısı bağlı mı? Değilse giriş e-postayla açılır, telefon seçeneği gizlenir. Okunamazsa açık sayılır. */
export async function smsSignInReady(): Promise<boolean> {
  const r = await api<{ sms?: unknown }>("/api/auth/methods").catch(() => null);
  return r ? r.sms !== false : true;
}
