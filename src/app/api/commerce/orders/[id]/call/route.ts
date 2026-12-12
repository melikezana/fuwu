import { NextRequest, NextResponse } from "next/server";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { bridgeOrderCall, callsConfigured, CallError } from "@/services/commerce/calls";

// Uygulama numarasıyla arama: talep katılımcı kontrolü ve hız sınırıyla veritabanında açılır, bağlantı sunucuda kurulur.
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "commerce.order.call", 6, 10 * 60_000, user.id);
  if (limited) return limited;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const { data, error } = await db.rpc("order_call_request", { p_order_id: id });
  const result = data as { error?: string; request_id?: string; side?: "customer" | "provider" } | null;
  if (error || result?.error || !result?.request_id || !result.side) return NextResponse.json({ error: error ? commerceDatabaseError(error) : result?.error ?? "service_unavailable" }, { status: 409 });
  try {
    await bridgeOrderCall(result.request_id, id, result.side);
    return NextResponse.json({ ok: true, message: "Telefonun birazdan FUWU numarasından çalacak. Açınca karşı tarafa bağlanacaksın." });
  } catch (e) {
    return NextResponse.json({ error: e instanceof CallError ? e.code : "service_unavailable" }, { status: 503 });
  }
}

export const POST = withCommerceApi(handlePOST);

/** Uygulama "Ara" düğmesini yalnızca santral bağlıyken gösterir (kapalıyken hep hata veren düğme olmasın). */
export function GET() {
  return NextResponse.json({ available: callsConfigured() }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
