import { NextRequest, NextResponse } from "next/server";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";

/** FUWU Home: müşteri tamamlanmış hizmeti için bakım hatırlatması kurar (1–24 ay) ya da kaldırır (months: null). */
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getServerAuthContext();
  if (!supabase || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "home.reminder", 30, 60_000, user.id);
  if (limited) return limited;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const months = body?.months === null ? null : Number(body?.months);
  if (!isUuid(id) || (months !== null && (!Number.isInteger(months) || months < 1 || months > 24))) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const { data, error } = await supabase.rpc("home_reminder_set" as never, { p_order_id: id, p_months: months } as never);
  if (error) return NextResponse.json({ error: commerceDatabaseError(error) }, { status: 409 });
  const result = data as { ok?: boolean; error?: string; months?: number | null } | null;
  if (result?.error) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, months: result?.months ?? null }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = withCommerceApi(handlePOST);
