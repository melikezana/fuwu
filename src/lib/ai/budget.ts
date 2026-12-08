import { checkIdentifierRateLimitWithRedis } from "@/lib/security/rateLimitRedis";

/**
 * Yapay zekâ özellikleri için tüm sitede saatlik çağrı bütçesi (OWASP LLM10: sınırsız tüketim).
 * Kişi başı oran sınırları her uç noktada ayrıca vardır; bu bütçe, çok sayıda hesapla yapılan
 * kötüye kullanımda faturanın patlamasını önler. Bütçe dolunca özellikler kural tabanlı yedeğe geçer.
 * Fuwi sohbetinin (analyze) kendi ayrı bütçesi vardır.
 */
const DEFAULT_FEATURE_BUDGET = 400;

export function getFeatureHourlyBudget(env: Record<string, string | undefined> = process.env) {
  const parsed = Number.parseInt(env.AI_FEATURE_HOURLY_BUDGET ?? "", 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 100_000 ? parsed : DEFAULT_FEATURE_BUDGET;
}

export const aiFeatureBudgetAction = "api.ai.feature-budget";

export async function consumeAiFeatureBudget(): Promise<boolean> {
  try {
    const result = await checkIdentifierRateLimitWithRedis({ action: aiFeatureBudgetAction, identifier: "site", limit: getFeatureHourlyBudget(), windowMs: 60 * 60 * 1000 });
    return result.allowed;
  } catch {
    // Sayaç okunamazsa kullanıcıyı cezalandırmayız; kişi başı sınırlar yine geçerlidir.
    return true;
  }
}
