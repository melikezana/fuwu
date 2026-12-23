import { after } from "next/server";
import type { AiProviderName } from "./model-gateway";
import { noteLocalOutcome } from "./circuit-memory";

/**
 * Yapay zekâ sağlayıcılarının gerçek sağlık kaydı.
 *
 * Her gerçek istekten sonra sonuç (çalıştı / şu nedenle çalışmadı) operations_health_checks
 * tablosuna 'ai_anthropic' ya da 'ai_openai' adıyla yazılır; yönetici "Sistem sağlığı" panelinde
 * yapay zekânın neden yedeğe düştüğünü tahmin etmeden görür. Yazma isteğin yanıtını beklemez
 * (after), durum değiştiğinde ya da 5 dakikada bir yapılır. Anahtar, kullanıcı metni ya da
 * sağlayıcının ham hata mesajı hiçbir zaman yazılmaz; yalnızca kısa, sabit bir Türkçe neden.
 */

export type AiFailureReason = "auth" | "permission" | "model" | "credit" | "rate" | "provider_down" | "network" | "output" | "bad_request" | "unknown";

type FailureLike = { code?: unknown; httpStatus?: unknown; errorType?: unknown; status?: unknown; type?: unknown };

const reasonText: Record<AiFailureReason, string> = {
  auth: "Anahtar geçersiz (401). Anahtarı sağlayıcı panelinde yenileyip Vercel'e yeniden yapıştır.",
  permission: "Anahtarın bu modele ya da bölgeye izni yok (403).",
  model: "Model adı bulunamadı. Model değişkenini boşalt; varsayılan model kullanılır.",
  credit: "Kredi ya da kota bitmiş. Sağlayıcı panelinde faturalandırmayı kontrol et.",
  rate: "Hız sınırına takıldı (429). Kısa süre sonra kendiliğinden düzelir.",
  provider_down: "Sağlayıcı geçici olarak yanıt vermiyor (5xx).",
  network: "Sağlayıcıya ulaşılamadı ya da süre doldu.",
  output: "Yanıt geldi ama beklenen biçimde değildi.",
  bad_request: "İstek reddedildi (400). Model adını ve hesap durumunu kontrol et.",
  unknown: "İstek başarısız.",
};

function text(value: unknown) {
  return typeof value === "string" ? value.toLowerCase() : "";
}

/** Hata nesnesinden kısa ve sırsız bir neden çıkarır. Ham sağlayıcı mesajı dönmez. */
export function describeAiFailure(error: unknown): { reason: AiFailureReason; detail: string } {
  const e = (error && typeof error === "object" ? error : {}) as FailureLike;
  const status = typeof e.httpStatus === "number" ? e.httpStatus : typeof e.status === "number" ? e.status : null;
  const code = text(e.code);
  const kind = `${text(e.errorType)} ${text(e.type)}`;
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  let reason: AiFailureReason = "unknown";
  if (/insufficient_quota|credit|billing/.test(`${kind} ${code} ${message}`)) reason = "credit";
  else if (status === 401 || /authentication|invalid_api_key/.test(`${kind} ${code}`) || code === "openai-key-missing") reason = "auth";
  else if (status === 403 || /permission/.test(kind)) reason = "permission";
  else if (status === 404 || /not_found|model_not_found/.test(`${kind} ${code}`) || code === "openai-model-missing") reason = "model";
  else if (status === 429 || /rate_limit/.test(kind)) reason = "rate";
  else if ((status !== null && status >= 500) || /overloaded|api_error|server_error/.test(kind)) reason = "provider_down";
  else if (status === 400) reason = "bad_request";
  else if (/network|deadline|timeout|abort/.test(`${code} ${message}`)) reason = "network";
  else if (/output|schema|json/.test(`${code} ${message}`)) reason = "output";
  return { reason, detail: reasonText[reason] };
}

/** Kendiliğinden düzelmeyen hatalar: yönetici müdahalesi gerekir (kredi, anahtar, izin, model). */
export const HARD_FAILURES: AiFailureReason[] = ["credit", "auth", "permission", "model"];
export function isHardFailureDetail(detail: string) {
  return HARD_FAILURES.some(reason => detail.includes(reasonText[reason]));
}

const RECORD_EVERY_MS = 5 * 60_000;
const lastRecorded = new Map<AiProviderName, { passed: boolean; at: number }>();

/** Aynı sonucu her istekte yazmamak için: durum değiştiyse ya da son yazımdan 5 dk geçtiyse yaz. */
export function shouldRecordAiHealth(provider: AiProviderName, passed: boolean, now = Date.now()) {
  const last = lastRecorded.get(provider);
  if (last && last.passed === passed && now - last.at < RECORD_EVERY_MS) return false;
  lastRecorded.set(provider, { passed, at: now });
  return true;
}

export function resetAiHealthMemory() {
  lastRecorded.clear();
}

function safeModel(model: string) {
  return /^[A-Za-z0-9._:/-]{1,80}$/.test(model) ? model : "model";
}

export function aiHealthDetail(model: string, error: unknown | null) {
  return (error ? `${safeModel(model)}: ${describeAiFailure(error).detail}` : `${safeModel(model)} gerçek isteğe yanıt verdi.`).slice(0, 480);
}

/**
 * Gerçek bir yapay zekâ isteğinin sonucunu kaydeder. Asla fırlatmaz, isteği bekletmez.
 * Test ortamında ve sunucu anahtarı yokken hiçbir şey yapmaz.
 */
export function recordAiOutcome(provider: AiProviderName, model: string, error: unknown | null, options: { force?: boolean } = {}) {
  if (process.env.VITEST || process.env.NODE_ENV === "test") return;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  const passed = !error;
  noteLocalOutcome(provider, passed ? null : describeAiFailure(error).reason);
  const wasPassing = lastRecorded.get(provider)?.passed !== false;
  if (!options.force && !shouldRecordAiHealth(provider, passed)) return;
  if (options.force) lastRecorded.set(provider, { passed, at: Date.now() });
  const detail = aiHealthDetail(model, error);
  // Kalıcı arıza (kredi, anahtar, model): kurucuya anında haber; sayfaya bakması beklenmez (AI denetimi A-01/A-02).
  // Aynı sağlayıcı için durum "başarısız"a yeni geçtiyse bir kez gönderilir (süreç belleği; yeniden başlatmada en fazla bir kez daha).
  if (!passed && wasPassing && HARD_FAILURES.includes(describeAiFailure(error).reason)) {
    void import("@/services/notifications/push").then(({ notifyAdmins }) => notifyAdmins({
      title: "Fuwi yapay zekâ kapalı",
      body: detail.slice(0, 200),
      path: "/admin/marketplace?view=health",
      event: "ai_hard_failure",
    })).catch(() => undefined);
  }
  const write = async () => {
    try {
      const { createSupabaseServiceRoleClient } = await import("@/lib/supabase/serviceRole");
      const db = createSupabaseServiceRoleClient();
      if (!db) return;
      await db.rpc("commerce_record_health", { p_name: `ai_${provider}`, p_passed: passed, p_detail: detail });
    } catch {
      // Sağlık kaydı yardımcıdır; hiçbir kullanıcı akışını etkilemez.
    }
  };
  try { after(write); } catch { void write(); }
}
