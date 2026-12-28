import { NextRequest, NextResponse } from "next/server";
import { logWarn } from "@/lib/logger";
import { checkApiRateLimit } from "@/lib/security/apiRateLimit";
import { assertSameOrigin, RequestBoundaryError } from "@/lib/security/requestBoundary";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getServerAuthContext } from "@/services/auth/server";

export const runtime = "nodejs";

/**
 * "Fuwi sohbetlerimi sil" (KVKK: işlemeyi durdurma ve silme hakkı; KVKK yapay zekâ tavsiyeleri).
 * Giriş yapmış kullanıcının ai_conversations kayıtları silinir (ai_messages ve ai_analyses cascade ile gider).
 * ai_feedback satırları metin içermez (yalnızca kategori/verdict); kalite izlemesi için kalır ama kişiden koparılır (user_id null).
 * Misafir sohbetleri zaten sunucuda tutulmaz. İşlem denetim kaydına yazılır (kaç satır); metin loglanmaz.
 */
export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const rate = await checkApiRateLimit(request, { action: "api.ai-assistant.history-delete", limit: 5, windowMs: 10 * 60_000 });
    if (!rate.allowed) return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    const { user } = await getServerAuthContext().catch(() => ({ user: null }));
    if (!user) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const db = createSupabaseServiceRoleClient();
    if (!db) return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 });

    const conversations = await db.from("ai_conversations" as never).delete().eq("user_id" as never, user.id as never).select("id");
    if (conversations.error) { logWarn("AI history delete failed.", { code: conversations.error.code }); return NextResponse.json({ ok: false, error: "delete_failed" }, { status: 500 }); }
    const feedback = await db.from("ai_feedback" as never).update({ user_id: null } as never).eq("user_id" as never, user.id as never).select("id");
    const deleted = (conversations.data as unknown as unknown[] | null)?.length ?? 0;
    const anonymized = (feedback.data as unknown as unknown[] | null)?.length ?? 0;
    await db.from("audit_logs" as never).insert({ actor_user_id: user.id, entity_type: "user", entity_id: user.id, action: "ai.history.deleted", metadata: { conversations: deleted, feedback_anonymized: anonymized } } as never);
    return NextResponse.json({ ok: true, deleted, anonymized });
  } catch (error) {
    if (error instanceof RequestBoundaryError) return NextResponse.json({ ok: false, error: "boundary" }, { status: error.status });
    logWarn("AI history delete threw.", {});
    return NextResponse.json({ ok: false, error: "failed" }, { status: 500 });
  }
}
