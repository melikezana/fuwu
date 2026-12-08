import { notifyChatMessage } from "@/services/notifications/push";
import { NextRequest, NextResponse } from "next/server";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";

// Sipariş içi mesajlaşma: yalnızca siparişin müşterisi ve ustası; numara, e-posta ve IBAN veritabanında maskelenir.
async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const after = request.nextUrl.searchParams.get("after");
  if (!isUuid(id) || (after && Number.isNaN(Date.parse(after)))) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const { data, error } = await db.rpc("order_chat_list", { p_order_id: id, ...(after ? { p_after: new Date(after).toISOString() } : {}) });
  return NextResponse.json(error ? { error: commerceDatabaseError(error) } : data, { status: error ? 409 : 200 });
}

async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "commerce.order.chat", 30, 60_000, user.id);
  if (limited) return limited;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isUuid(id) || typeof body?.body !== "string" || !body.body.trim() || body.body.length > 1000) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const { data, error } = await db.rpc("order_chat_send", { p_order_id: id, p_body: body.body });
  const failure = data && typeof data === "object" && !Array.isArray(data) && "error" in data ? String((data as { error: unknown }).error) : null;
  if (!error && !failure) notifyChatMessage(id, user.id);
  return NextResponse.json(error || failure ? { error: error ? commerceDatabaseError(error) : failure } : { message: data }, { status: error || failure ? 409 : 201 });
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
