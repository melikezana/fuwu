import { getServerAuthContext } from "@/services/auth/server";
import { hasAdminRole } from "@/services/auth/constants";
import { getAiUsage, type AiUsageSummary } from "@/services/admin/founder-metrics";
import { knowledgeStats } from "@/lib/ai/knowledge";
import { FUWI_PROMPT_VERSION } from "@/lib/ai/prompt-version";

/**
 * Admin › Yapay zekâ: Fuwi'nin kullanım, maliyet, memnuniyet ve inceleme kuyruğu özeti. Tüm sayılar metinsizdir;
 * kullanıcı mesajı bu panele hiç gelmez. Okunamazsa null (panel "veri yok" der), hata fırlatmaz.
 */
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : 0);
const rows = <T>(value: unknown, map: (row: Record<string, unknown>) => T): T[] => (Array.isArray(value) ? value.filter(record).map(map) : []);

export type AiFeedbackSummary = {
  total: number; up: number; down: number; degradedDown: number; pendingReview: number;
  byCategory: { category: string; total: number; down: number }[];
  reasons: { reason: string; n: number }[];
  byVersion: { version: string; total: number; down: number }[];
  usageByFeature: { feature: string; calls: number; tokens: number }[];
  flaggedExtras: number; criticalAnalyses: number;
};
export type AiFeedbackRow = { id: number; created_at: string; detected_category: string; reason: string | null; risk_level: string | null; knowledge_refs: string[]; degraded: boolean; prompt_version: string | null; locale: string };

export async function getAiFeedbackSummary(days = 30): Promise<AiFeedbackSummary | null> {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return null;
  try {
    const { data, error } = await supabase.rpc("admin_ai_feedback_summary" as never, { p_days: days } as never).abortSignal(AbortSignal.timeout(8000));
    const raw: unknown = data;
    if (error || !record(raw)) return null;
    return {
      total: num(raw.total), up: num(raw.up), down: num(raw.down), degradedDown: num(raw.degraded_down), pendingReview: num(raw.pending_review),
      byCategory: rows(raw.by_category, r => ({ category: String(r.category ?? ""), total: num(r.total), down: num(r.down) })),
      reasons: rows(raw.reasons, r => ({ reason: String(r.reason ?? ""), n: num(r.n) })),
      byVersion: rows(raw.by_version, r => ({ version: String(r.version ?? ""), total: num(r.total), down: num(r.down) })),
      usageByFeature: rows(raw.usage_by_feature, r => ({ feature: String(r.feature ?? ""), calls: num(r.calls), tokens: num(r.tokens) })),
      flaggedExtras: num(raw.flagged_extras), criticalAnalyses: num(raw.critical_analyses),
    };
  } catch { return null; }
}

export async function getAiFeedbackQueue(limit = 50): Promise<AiFeedbackRow[]> {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return [];
  try {
    const { data, error } = await supabase.rpc("admin_ai_feedback_queue" as never, { p_limit: limit } as never).abortSignal(AbortSignal.timeout(8000));
    if (error) return [];
    return rows(data, r => ({
      id: num(r.id), created_at: String(r.created_at ?? ""), detected_category: String(r.detected_category ?? ""), reason: typeof r.reason === "string" ? r.reason : null,
      risk_level: typeof r.risk_level === "string" ? r.risk_level : null, knowledge_refs: Array.isArray(r.knowledge_refs) ? r.knowledge_refs.map(String) : [], degraded: r.degraded === true,
      prompt_version: typeof r.prompt_version === "string" ? r.prompt_version : null, locale: String(r.locale ?? "tr"),
    }));
  } catch { return []; }
}

/** Admin düzeltmesi: yalnızca inceleme sütunları (RLS grant). Onaylı düzeltmeler değerlendirme setine aday olur. */
export async function reviewAiFeedback(id: number, correctedCategory: string | null, status: "reviewed" | "accepted" | "rejected") {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return { ok: false as const, error: "forbidden" };
  const { error } = await supabase.from("ai_feedback" as never).update({ corrected_category: correctedCategory, review_status: status, reviewed_by: user.id, reviewed_at: new Date().toISOString() } as never).eq("id", id);
  return error ? { ok: false as const, error: error.code } : { ok: true as const };
}

export async function getAiIntelligence(days = 30): Promise<{ usage: AiUsageSummary | null; feedback: AiFeedbackSummary | null; queue: AiFeedbackRow[]; knowledge: ReturnType<typeof knowledgeStats>; promptVersion: string }> {
  const [usage, feedback, queue] = await Promise.all([getAiUsage(days), getAiFeedbackSummary(days), getAiFeedbackQueue(30)]);
  return { usage, feedback, queue, knowledge: knowledgeStats(), promptVersion: FUWI_PROMPT_VERSION };
}
