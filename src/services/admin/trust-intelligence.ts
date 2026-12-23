import { getServerAuthContext } from "@/services/auth/server";
import { hasAdminRole } from "@/services/auth/constants";
import { scoreTrustSignals, summarizeRisk, type RiskSignal, type TrustSignalsRaw } from "@/lib/trust/risk-signals";
import { analyzeReview, summarizeReviews, type ReviewAnalysis } from "@/lib/ai/review-analysis";

/**
 * Admin › Güven: kural tabanlı risk sinyalleri ve yorum analizi. Her iki RPC de yalnızca admin için çalışır;
 * okunamazsa null (panel "veri yok" der). Otomatik yaptırım yoktur; karar admin'indir.
 */
export type TrustIntelligence = {
  signals: RiskSignal[];
  risk: ReturnType<typeof summarizeRisk>;
  reviews: { summary: ReturnType<typeof summarizeReviews>; flagged: Array<{ id: string; providerId: string; rating: number; createdAt: string; hasOrder: boolean; analysis: ReviewAnalysis; excerpt: string }> };
} | null;

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));

export async function getTrustIntelligence(days = 30): Promise<TrustIntelligence> {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return null;
  try {
    const [signalsRes, reviewsRes] = await Promise.all([
      supabase.rpc("admin_trust_signals" as never, { p_days: days } as never).abortSignal(AbortSignal.timeout(8000)),
      supabase.rpc("admin_recent_reviews" as never, { p_limit: 200 } as never).abortSignal(AbortSignal.timeout(8000)),
    ]);
    if (signalsRes.error || !record(signalsRes.data)) return null;
    const signals = scoreTrustSignals(signalsRes.data as TrustSignalsRaw);
    const reviewRows = Array.isArray(reviewsRes.data) ? (reviewsRes.data as Array<Record<string, unknown>>).filter(record) : [];
    const items = reviewRows.map(r => ({ id: String(r.id ?? ""), providerId: String(r.provider_id ?? ""), rating: Number(r.rating) || 0, comment: typeof r.comment === "string" ? r.comment : null, createdAt: String(r.created_at ?? ""), hasOrder: r.has_order === true }));
    const flagged = items
      .map(item => ({ ...item, analysis: analyzeReview(item) }))
      .filter(item => item.analysis.needsHumanReview || !item.hasOrder)
      .map(({ comment, ...item }) => ({ ...item, excerpt: (comment ?? "").slice(0, 160) }));
    return { signals, risk: summarizeRisk(signals), reviews: { summary: summarizeReviews(items), flagged } };
  } catch { return null; }
}
