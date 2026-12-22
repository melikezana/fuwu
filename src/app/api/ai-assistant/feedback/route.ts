import { NextRequest, NextResponse } from "next/server";
import { assistantCategories } from "@/lib/ai/assistant-schema";
import { FUWI_PROMPT_VERSION } from "@/lib/ai/prompt-version";
import { checkApiRateLimit } from "@/lib/security/apiRateLimit";
import { assertSameOrigin, boundRequestBody, RequestBoundaryError } from "@/lib/security/requestBoundary";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getServerAuthContext } from "@/services/auth/server";
import { logWarn } from "@/lib/logger";

export const runtime = "nodejs";

/**
 * Fuwi geri bildirimi: "işe yaradı / yaramadı" + sebep. Mesaj metni alınmaz ve saklanmaz; yalnızca cevabın
 * sınıflandırma meta verisi. Misafir de gönderebilir (oran sınırı IP bazlı). Yazma service role ile; RLS istemciye kapalı.
 */
const REASONS = new Set(["yanlis_kategori", "eksik_bilgi", "yanlis_bilgi", "guvenlik", "anlasilmaz", "diger"]);
const RISKS = new Set(["LOW", "MODERATE", "HIGH", "CRITICAL"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const bytes = await boundRequestBody(request, 4 * 1024);
    const rate = await checkApiRateLimit(request, { action: "api.ai-assistant.feedback", limit: 20, windowMs: 10 * 60_000 });
    if (!rate.allowed) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    const body = JSON.parse(Buffer.from(bytes).toString("utf8")) as Record<string, unknown>;
    const verdict = body.verdict === "up" || body.verdict === "down" ? body.verdict : null;
    const detected = typeof body.category === "string" && (assistantCategories as readonly string[]).includes(body.category) ? body.category : null;
    if (!verdict || !detected) return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
    const reason = typeof body.reason === "string" && REASONS.has(body.reason) ? body.reason : null;
    const risk = typeof body.riskLevel === "string" && RISKS.has(body.riskLevel) ? body.riskLevel : null;
    const refs = Array.isArray(body.knowledgeRefs) ? body.knowledgeRefs.filter((r): r is string => typeof r === "string" && /^[a-z0-9-]{1,40}$/.test(r)).slice(0, 5) : [];
    const conversationId = typeof body.conversationId === "string" && UUID.test(body.conversationId) ? body.conversationId : null;
    const locale = typeof body.locale === "string" && ["tr", "en", "ar", "ru"].includes(body.locale) ? body.locale : "tr";
    const { user } = await getServerAuthContext().catch(() => ({ user: null }));
    const db = createSupabaseServiceRoleClient();
    if (!db) return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 });
    const { error } = await db.from("ai_feedback" as never).insert({
      user_id: user?.id ?? null, conversation_id: conversationId, verdict, reason, detected_category: detected, risk_level: risk,
      knowledge_refs: refs, degraded: body.degraded === true, locale, prompt_version: FUWI_PROMPT_VERSION,
    } as never);
    if (error) { logWarn("AI feedback insert failed.", { code: error.code }); return NextResponse.json({ ok: false, error: "write_failed" }, { status: 500 }); }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof RequestBoundaryError) return NextResponse.json({ ok: false, error: "boundary" }, { status: error.status });
    return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  }
}
