import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { AssistError, orderBrief, type BriefInput } from "@/services/ai/order-assist";

// Fuwi iş özeti: yalnızca usta tarafı (profil sahibi ya da işe atanan ekip üyesi) görür.
async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "order.brief", 30, 10 * 60_000, user.id);
  if (limited) return limited;
  const { data: owned } = await supabase.from("commerce_orders").select("customer_id,service_name,variant_name,scope,customer_note,district_name,addons,status").eq("id", id).maybeSingle();
  let order: (BriefInput & { status: string }) | null = null;
  if (owned) {
    if (owned.customer_id === user.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    order = owned as unknown as BriefInput & { status: string };
  } else {
    const { data: crew } = await supabase.rpc("crew_order_view" as never, { p_order_id: id } as never);
    order = (crew as { order?: BriefInput & { status: string } } | null)?.order ?? null;
  }
  if (!order) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  if (!["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(order.status)) return NextResponse.json({ brief: null });
  try { return NextResponse.json({ brief: await orderBrief(id, order) }); }
  catch (error) { return NextResponse.json({ error: error instanceof AssistError ? error.code : "service_unavailable" }, { status: 503 }); }
}

export const GET = withCommerceApi(handleGET);
