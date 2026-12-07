import { NextRequest, NextResponse } from "next/server";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { FUWI_LOCALES, type FuwiLocale } from "@/lib/ai/locale";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { AssistError, translateMessages } from "@/services/ai/order-assist";

// Sipariş mesajı çevirisi: yalnızca siparişin tarafları, yalnızca o siparişin mesajları için.
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "order.translate", 30, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null) as { ids?: unknown; target?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids.filter((value): value is string => typeof value === "string" && isUuid(value)).slice(0, 20) : [];
  const target = FUWI_LOCALES.find(lang => lang === body?.target) as FuwiLocale | undefined;
  if (!isUuid(id) || !ids.length || !target) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  // Taraf kontrolü sohbet fonksiyonunda: müşteri, usta ya da işe atanan ekip üyesi değilse hata döner.
  const { data, error } = await supabase.rpc("order_chat_list", { p_order_id: id });
  if (error) return NextResponse.json({ error: commerceDatabaseError(error) }, { status: 409 });
  const messages = ((data as { messages?: { id: string; body: string }[] } | null)?.messages ?? []).filter(m => ids.includes(m.id));
  try { return NextResponse.json({ translations: await translateMessages(messages, target) }); }
  catch (error) { return NextResponse.json({ error: error instanceof AssistError ? error.code : "service_unavailable" }, { status: 503 }); }
}

export const POST = withCommerceApi(handlePOST);
