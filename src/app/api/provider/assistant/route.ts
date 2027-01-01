import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { serviceActiveStatuses } from "@/lib/commerce/order-state";
import { getServerAuthContext } from "@/services/auth/server";
import { ASSISTANT_MAX_CHARS, answerProviderQuestion, detectProviderQuestion, monthStartIstanbul, type AssistantData } from "@/lib/providers/assistant";
import type { SecretaryThread } from "@/lib/providers/secretary";
import { routeProviderQuestion } from "@/services/ai/provider-router";
import { detectPromptInjection } from "@/lib/ai/guardrails";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60_000;
const orderColumns = "id,service_name,district_name,starts_at,ends_at,status";

/**
 * "Fuwi'ye sor": ustanın sorusunu kendi FUWU kayıtlarından cevaplar. Yalnızca okur, hiçbir şey yazmaz.
 * İzin günü gibi değişiklikler burada yalnızca taslak olarak döner; kayıt ayrı onay ucundadır (./confirm).
 * Usta kimliği istemciden alınmaz; oturumdaki kullanıcının kendi usta profili kullanılır ve sorgular
 * kullanıcının kendi oturumuyla (RLS) yapılır. Soru metni saklanmaz ve günlüklere yazılmaz.
 * Kuralların anlamadığı cümle, iletişim ve özel nitelikli veri maskelendikten sonra modele yalnızca araç seçimi için gider.
 */
async function handlePOST(request: NextRequest) {
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.assistant", 30, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text.length < 2 || text.length > ASSISTANT_MAX_CHARS) return NextResponse.json({ error: "assistant_text_invalid" }, { status: 400 });
  const { data: provider } = await supabase.from("providers").select("id").eq("user_id", user.id).maybeSingle();
  if (!provider) return NextResponse.json({ error: "provider_not_found" }, { status: 404 });

  const now = new Date().getTime();
  // Önce kurallar (anında, ücretsiz). Anlaşılmayan cümle için yapay zekâ yalnızca izinli araç seçer; cevap yine kayıttan kurulur.
  let question = detectProviderQuestion(text, now);
  let via: "rules" | "ai" = "rules";
  if (question.tool === "unknown" && !detectPromptInjection(text)) {
    question = await routeProviderQuestion(text, now);
    if (question.tool !== "unknown") via = "ai";
  }
  const data: AssistantData = { now };
  const orders = () => supabase.from("commerce_orders");
  if (question.tool === "schedule" || question.tool === "overdue" || question.tool === "free_hours" || question.tool === "time_off") {
    const result = await orders().select(orderColumns).eq("provider_id", provider.id).in("status", serviceActiveStatuses).order("starts_at").limit(60);
    if (result.error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
    data.orders = result.data as AssistantData["orders"];
    if (question.tool === "free_hours" || question.tool === "time_off") {
      const [hours, off] = await Promise.all([
        supabase.from("provider_availability").select("weekday,starts_at,ends_at").eq("provider_id", provider.id),
        supabase.from("provider_time_off").select("day").eq("provider_id", provider.id),
      ]);
      if (hours.error || off.error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
      data.hours = hours.data as AssistantData["hours"];
      data.daysOff = ((off.data ?? []) as { day: string }[]).map(row => row.day);
    }
  } else if (question.tool === "earnings_month") {
    const result = await orders().select("provider_gross_minor,commission_minor").eq("provider_id", provider.id).eq("status", "COMPLETED").gte("ends_at", new Date(monthStartIstanbul(now)).toISOString()).limit(500);
    if (result.error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
    data.completed = result.data as AssistantData["completed"];
  } else if (question.tool === "cancelled") {
    const result = await orders().select("id,service_name,starts_at").eq("provider_id", provider.id).eq("status", "CANCELLED").gte("starts_at", new Date(now - 30 * DAY).toISOString()).order("starts_at", { ascending: false }).limit(60);
    if (result.error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
    data.cancelled = result.data as AssistantData["cancelled"];
  } else if (question.tool === "messages") {
    const result = await (supabase as unknown as SupabaseClient).rpc("order_chat_inbox");
    if (result.error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
    data.threads = (Array.isArray(result.data) ? result.data : []).filter((row: { side?: string }) => row.side === "provider") as SecretaryThread[];
  }
  return NextResponse.json({ tool: question.tool, via, answer: answerProviderQuestion(question, data) }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
