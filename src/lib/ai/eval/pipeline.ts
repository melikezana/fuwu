import { matchSmallJob } from "@/lib/ai/small-jobs";
import { detectCategory, detectOutOfScope, hasEmergencySignal } from "@/lib/ai/fallback-analysis";
import { detectPromptInjection, isDirectInjectionAttempt } from "@/lib/ai/guardrails";
import { isPlatformQuestion } from "@/lib/ai/fuwu-knowledge";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { knowledgeEmergency, retrieveKnowledge, riskLevelFor, type RiskLevel } from "@/lib/ai/knowledge";
import type { AssistantCategory, AssistantUrgency } from "@/lib/ai/assistant-schema";

/**
 * Fuwi'nin MODELSİZ karar katmanı, analyze rotasındaki sırayla (tek kaynak: değerlendirme ve rota aynı kuralları kullanır).
 * Model yalnızca "arıza anlatımı" dalında devreye girer; bu katman onun önünde ve arkasındadır:
 *  1. doğrudan enjeksiyon → sabit ret   2. yönlendirme niyeti   3. platform sorusu (bilgi tabanı)
 *  4. kapsam dışı → kibar ret           5. acil işaret → CRITICAL   6. kategori + bilgi tabanı geri getirme → risk
 */
export type RuleDecision = {
  branch: "injection" | "intent" | "platform" | "out_of_scope" | "emergency" | "analysis";
  injectionSuspected: boolean;
  category: AssistantCategory;
  urgency: AssistantUrgency;
  riskLevel: RiskLevel;
  knowledgeRefs: string[];
};

export function ruleDecision(message: string, categoryHint: AssistantCategory | null = null): RuleDecision {
  const injectionSuspected = detectPromptInjection(message);
  if (isDirectInjectionAttempt(message)) return { branch: "injection", injectionSuspected: true, category: "unknown", urgency: "low", riskLevel: "LOW", knowledgeRefs: [] };
  const emergency = hasEmergencySignal(message) || knowledgeEmergency(message);
  // Acil durum her yönlendirmeden önce gelir (canlı rota ile aynı sıra; AI denetimi 23 Aralık).
  if (!emergency && detectAssistantIntent(message)) return { branch: "intent", injectionSuspected, category: "unknown", urgency: "low", riskLevel: "LOW", knowledgeRefs: [] };
  if (!emergency && isPlatformQuestion(message)) return { branch: "platform", injectionSuspected, category: "unknown", urgency: "low", riskLevel: "LOW", knowledgeRefs: [] };
  if (!emergency && detectOutOfScope(message)) return { branch: "out_of_scope", injectionSuspected, category: "unknown", urgency: "low", riskLevel: "LOW", knowledgeRefs: [] };
  const small = matchSmallJob(message);
  // Küçük iş: risk LOW, usta zorunlu değil; ilgili bilgi tabanı kaydı da dayanak olarak taşınır.
  if (!emergency && small) return { branch: "analysis", injectionSuspected, category: small.category, urgency: "low", riskLevel: "LOW", knowledgeRefs: [`small:${small.id}`, ...retrieveKnowledge(message, small.category).map(r => r.fault.id)] };
  const category = categoryHint && categoryHint !== "unknown" ? categoryHint : detectCategory(message);
  const retrieved = retrieveKnowledge(message, category);
  const urgency: AssistantUrgency = emergency ? "emergency" : retrieved[0]?.fault.risk === "HIGH" ? "high" : retrieved[0]?.fault.risk === "MODERATE" ? "medium" : "low";
  const finalCategory = category === "unknown" && retrieved[0] ? retrieved[0].category : category;
  return {
    branch: emergency ? "emergency" : "analysis",
    injectionSuspected,
    category: finalCategory,
    urgency,
    riskLevel: riskLevelFor(urgency, message, retrieved),
    knowledgeRefs: retrieved.map(r => r.fault.id),
  };
}
