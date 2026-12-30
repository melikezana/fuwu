import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { getRequestOrigin } from "@/lib/security/safeRedirect";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { cleanName, inviteMember, joinTeam, leaveTeam, listTeam, membership, removeMember, TeamError, MEMBER_ROLES, setMemberRole, type MemberRole } from "@/services/trust/team";

// Usta ekibi: usta davet eder/çıkarır; davetli kendi hesabıyla katılır ya da ayrılır.
const codeOf = (error: unknown) => (error instanceof TeamError ? (error.code === "not_found" ? "team_member_not_found" : error.code) : "service_unavailable");
const status: Record<string, number> = { provider_required: 403, team_member_not_found: 404, invalid_selection: 400, service_unavailable: 503 };
const fail = (error: unknown) => { const code = codeOf(error); return NextResponse.json({ error: code }, { status: status[code] ?? 409 }); };

async function handleGET() {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const team = await listTeam(user.id).catch(error => { if (error instanceof TeamError && error.code === "provider_required") return null; throw error; });
    if (team) return NextResponse.json({ role: "owner", ...team });
    const member = await membership(user.id);
    return NextResponse.json(member ? { role: "member", membership: member } : { role: "none" });
  } catch (error) { return fail(error); }
}

async function handlePOST(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.team", 20, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null) as { action?: string; name?: unknown; id?: unknown; token?: unknown; adultAttested?: unknown; role?: unknown; qualifiedCategories?: unknown } | null;
  try {
    if (body?.action === "invite") {
      const name = cleanName(body.name);
      if (!name) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
      return NextResponse.json({ invite: await inviteMember(user.id, name, getRequestOrigin(request)) });
    }
    if (body?.action === "remove" && typeof body.id === "string" && isUuid(body.id)) { await removeMember(user.id, body.id); return NextResponse.json({ ok: true }); }
    if (body?.action === "join" && typeof body.token === "string") return NextResponse.json({ membership: await joinTeam(user.id, body.token, body.adultAttested === true) });
    if (body?.action === "role" && typeof body.id === "string" && isUuid(body.id) && typeof body.role === "string" && (MEMBER_ROLES as string[]).includes(body.role)) {
      const slugs = Array.isArray(body.qualifiedCategories) ? body.qualifiedCategories.filter((v): v is string => typeof v === "string") : [];
      return NextResponse.json(await setMemberRole(user.id, body.id, body.role as MemberRole, slugs));
    }
    if (body?.action === "leave") { await leaveTeam(user.id); return NextResponse.json({ ok: true }); }
    return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  } catch (error) { return fail(error); }
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
