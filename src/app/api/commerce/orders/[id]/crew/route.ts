import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { notifyCrewAssigned, notifyCrewDecision } from "@/services/notifications/push";
import { assignCrew, crewChoices, decideCrew, TeamError } from "@/services/trust/team";

// "Bu işe kim gidecek?": usta siparişi ekibinden uygun (18+, Face ID, yetkinlik) birine atar ya da kendine geri alır.
// Atama müşteri onayı bekler: müşteri aynı uçta { decision: "approved" | "rejected" } gönderir.
type Context = { params: Promise<{ id: string }> };
const codeOf = (error: unknown) => (error instanceof TeamError ? (error.code === "not_found" ? "team_member_not_found" : error.code) : "service_unavailable");
const fail = (error: unknown) => { const code = codeOf(error); return NextResponse.json({ error: code }, { status: code === "service_unavailable" ? 503 : code === "provider_required" ? 403 : code === "team_member_not_found" ? 404 : 409 }); };

async function handleGET(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try { return NextResponse.json(await crewChoices(user.id, id)); } catch (error) { return fail(error); }
}

async function handlePOST(request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "order.crew", 20, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null) as { memberId?: unknown; decision?: unknown } | null;
  if (body?.decision === "approved" || body?.decision === "rejected") {
    try {
      const result = await decideCrew(user.id, id, body.decision);
      notifyCrewDecision(id, result.decision, result.member, user.id);
      return NextResponse.json({ decision: result.decision });
    } catch (error) { return fail(error); }
  }
  const raw = body?.memberId;
  const memberId = raw === null ? null : typeof raw === "string" && isUuid(raw) ? raw : undefined;
  if (memberId === undefined) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  try {
    const result = await assignCrew(user.id, id, memberId);
    // Müşteri gelecek kişiyi önceden bilir ve onaylar; ekip üyesine bildirim onaydan sonra gider.
    if (result.changed) notifyCrewAssigned(id, result.member, user.id);
    return NextResponse.json({ assigned: result.assigned, decision: result.decision });
  } catch (error) { return fail(error); }
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
