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
export function recordAiUsage(provider: AiProviderName, model: string, feature: string, usage: AiUsage | null) {
  if (!usage) return;
  const row = { provider, model: model.slice(0, 80), feature: feature.replace(/[^a-z0-9_-]/gi, "").slice(0, 40) || "fuwi", input_tokens: usage.inputTokens, output_tokens: usage.outputTokens, cached_input_tokens: usage.cachedInputTokens };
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
