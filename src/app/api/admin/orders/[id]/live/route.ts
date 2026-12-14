import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { isUuid } from "@/lib/utils/validation";
import { getAdminAccess } from "@/services/admin";
import { getServerAuthContext } from "@/services/auth/server";

export const dynamic = "force-dynamic";

// Admin canlı takip: usta yoldayken ya da iş sürerken ustanın son konumu. Yalnızca admin; müşterinin konumu dönmez.
async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAdminAccess();
  if (!access.ok) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { user } = await getServerAuthContext();
  const limited = await commerceRateLimit(request, "admin.order-live", 40, 60_000, user?.id);
  if (limited) return limited;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const db = createSupabaseServiceRoleClient();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const { data: order } = await db.from("commerce_orders").select("status").eq("id", id).maybeSingle();
  if (!order) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  let providerPosition = null;
  if (order.status === "PROVIDER_ON_THE_WAY" || order.status === "IN_PROGRESS") {
    const { data } = await db.from("order_presence" as never).select("lat,lng,accuracy_m,recorded_at").eq("order_id" as never, id as never).eq("side" as never, "provider" as never).maybeSingle();
    providerPosition = data;
  }
  return NextResponse.json({ status: order.status, providerPosition }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withCommerceApi(handleGET);
