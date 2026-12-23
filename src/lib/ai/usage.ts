import { after } from "next/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { logWarn } from "@/lib/logger";
import type { AiProviderName, AiUsage } from "./model-gateway";

/**
 * Yapay zekâ maliyet ölçümü: her gerçek model çağrısının token sayıları `ai_usage` tablosuna yazılır
 * (sağlayıcı, model, özellik; kullanıcı metni ya da kimlik yazılmaz). Fiyat kodda sabitlenmez:
 * admin `app_settings.ai_model_prices` ile USD/1M token girer; girilmemişse panel yalnızca token gösterir.
 * Yazma yanıtı beklemez; hata akışı etkilemez.
 */
export type AiOutcome = "ok" | "error" | "timeout" | "fallback";
export type AiCallMeta = { latencyMs?: number | null; outcome?: AiOutcome; errorCode?: string | null };

/** Jeton kullanımı + gecikme/sonuç. Hata çağrıları jeton 0 ile yazılır ki hata oranı ölçülsün (AI denetimi, 23 Aralık). */
export function recordAiUsage(provider: AiProviderName, model: string, feature: string, usage: AiUsage | null, meta: AiCallMeta = {}) {
  const outcome = meta.outcome ?? "ok";
  if (!usage && outcome === "ok") return;
  const tokens = usage ?? { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
  const row = { provider, model: model.slice(0, 80), feature: feature.replace(/[^a-z0-9_-]/gi, "").slice(0, 40) || "fuwi", input_tokens: tokens.inputTokens, output_tokens: tokens.outputTokens, cached_input_tokens: tokens.cachedInputTokens, latency_ms: meta.latencyMs == null ? null : Math.max(0, Math.min(600_000, Math.round(meta.latencyMs))), outcome, error_code: meta.errorCode ? meta.errorCode.replace(/[^a-z0-9_.-]/gi, "").slice(0, 60) || null : null };
  const write = async () => {
    try {
      const db = createSupabaseServiceRoleClient();
      if (!db) return;
      const { error } = await db.from("ai_usage" as never).insert(row as never);
      if (error) logWarn("AI usage write failed.", { feature: row.feature, code: error.code });
    } catch { logWarn("AI usage write failed.", { feature: row.feature }); }
  };
  try { after(write); } catch { void write(); }
}
