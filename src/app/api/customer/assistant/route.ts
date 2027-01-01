import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { trackingStatuses } from "@/lib/commerce/order-state";
import { getServerAuthContext } from "@/services/auth/server";
import { ASSISTANT_MAX_CHARS } from "@/lib/providers/assistant";
import { answerCustomerQuestion, detectCustomerQuestion, type AskOrder } from "@/lib/fuwi/customer-assistant";

export const dynamic = "force-dynamic";

/**
 * Müşterinin "Fuwi'ye sor" ucu: soruyu müşterinin kendi siparişlerinden cevaplar. Yalnızca okur, hiçbir şey yazmaz.
 * Müşteri kimliği istemciden alınmaz; sorgu oturumdaki kullanıcının kendi oturumuyla (RLS) ve kendi kimliğiyle yapılır.
 * Adres, not ve usta iletişim bilgisi istenmez. Model çağrılmaz; soru metni saklanmaz ve günlüklere yazılmaz.
 */
async function handlePOST(request: NextRequest) {
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "customer.assistant", 30, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text.length < 2 || text.length > ASSISTANT_MAX_CHARS) return NextResponse.json({ error: "assistant_text_invalid" }, { status: 400 });
  const question = detectCustomerQuestion(text);
  let orders: AskOrder[] = [];
  if (question.tool !== "find" && question.tool !== "unknown") {
    const result = await supabase.from("commerce_orders").select("id,service_name,provider_name,starts_at,status,total_minor").eq("customer_id", user.id).in("status", trackingStatuses).order("starts_at").limit(30);
    if (result.error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
    orders = (result.data ?? []) as AskOrder[];
  }
  return NextResponse.json({ tool: question.tool, via: "rules", answer: answerCustomerQuestion(question, { now: new Date().getTime(), orders }) }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
