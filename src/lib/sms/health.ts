import { after } from "next/server";

/**
 * Doğrulama SMS'i sonucunu yönetici "Sistem sağlığı" paneline yazar (operations_health_checks · sms).
 * Numara ve kod yazılmaz; yalnızca hat ve sağlayıcı hata kodu. Aynı sonuç 5 dakikada bir yazılır,
 * durum değişince hemen. Asla fırlatmaz ve isteği bekletmez.
 */
const RECORD_EVERY_MS = 5 * 60_000;
let last: { passed: boolean; at: number } | null = null;

const reasons: Record<string, string> = {
  "30": "Netgsm kullanıcı adı/şifresi hatalı ya da API erişimi kapalı (Netgsm › Ayarlar › API işlemleri; IP kısıtı varsa kaldır).",
  "40": "Gönderici başlığı (NETGSM_HEADER) Netgsm hesabında tanımlı değil.",
  "41": "Gönderici başlığı geçersiz.",
  "60": "OTP paketi bitmiş; normal SMS hattı da gönderemedi.",
  "70": "Netgsm isteği reddetti (parametre).",
  "80": "Netgsm gönderim sınırı aşıldı.",
  "85": "Aynı numaraya çok sık gönderim.",
  network: "Netgsm'e zamanında ulaşılamadı.",
  config: "SMS ayarları eksik (SMS_PROVIDER=netgsm, NETGSM_USERCODE, NETGSM_PASSWORD, NETGSM_HEADER).",
};

export function smsHealthDetail(result: { ok: boolean; code?: string; channel?: "otp" | "sms" }) {
  if (result.ok) return result.channel === "otp" ? "Kod Netgsm OTP hattından gönderildi." : "Kod Netgsm normal SMS hattından gönderildi (OTP paketi yok ya da kapalı).";
  return `Kod gönderilemedi: ${reasons[result.code ?? ""] ?? `Netgsm hata kodu ${result.code ?? "?"}.`}`;
}

export function shouldRecordSmsHealth(passed: boolean, now = Date.now()) {
  if (last && last.passed === passed && now - last.at < RECORD_EVERY_MS) return false;
  last = { passed, at: now };
  return true;
}

export function resetSmsHealthMemory() { last = null; }

export function recordSmsOutcome(result: { ok: boolean; code?: string; channel?: "otp" | "sms" }) {
  if (process.env.VITEST || process.env.NODE_ENV === "test") return;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  if (!shouldRecordSmsHealth(result.ok)) return;
  const detail = smsHealthDetail(result);
  const write = async () => {
    try {
      const { createSupabaseServiceRoleClient } = await import("@/lib/supabase/serviceRole");
      const db = createSupabaseServiceRoleClient();
      if (!db) return;
      await db.rpc("commerce_record_health", { p_name: "sms", p_passed: result.ok, p_detail: detail });
    } catch {
      // Sağlık kaydı yardımcıdır; giriş akışını etkilemez.
    }
  };
  try { after(write); } catch { void write(); }
}
