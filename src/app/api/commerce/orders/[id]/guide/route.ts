import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { customerGuide, type GuideInput } from "@/services/ai/customer-guide";

export const dynamic = "force-dynamic";

const GUIDE_STATUSES = ["CONFIRMED", "PROVIDER_ON_THE_WAY"];

// "Usta gelmeden önce" kartı: yalnızca siparişin müşterisi görür (usta ve ekip için iş özeti ayrıdır).
// Sipariş kullanıcının kendi oturumuyla okunur; RLS başkasının siparişini zaten göstermez.
async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "order.guide", 30, 10 * 60_000, user.id);
  if (limited) return limited;
  const { data } = await supabase.from("commerce_orders").select("customer_id,service_name,variant_name,scope,customer_note,status").eq("id", id).maybeSingle();
  const order = data as (GuideInput & { customer_id: string; status: string }) | null;
  if (!order) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  if (order.customer_id !== user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!GUIDE_STATUSES.includes(order.status)) return NextResponse.json({ guide: null }, { headers: { "Cache-Control": "no-store" } });
  const guide = await customerGuide(id, { service_name: order.service_name, variant_name: order.variant_name, scope: order.scope, customer_note: order.customer_note });
  return NextResponse.json({ guide }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withCommerceApi(handleGET);
