import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { getServerAuthContext } from "@/services/auth/server";
import { hasAdminRole } from "@/services/auth/constants";
import { CLIENT_PRODUCT_EVENTS, isProductEvent, trackProductEvent, type ProductEventRole } from "@/services/analytics/product-events";

/**
 * İstemci tarafı ürün olayı (ör. kategori görüntülendi, Fuwi başladı). Yalnızca allowlist olaylar ve alanlar;
 * sipariş/para olayları buradan yazılamaz. Çerez onayı istemcide kontrol edilir; kişisel veri taşınmaz.
 */
async function handlePOST(request: NextRequest) {
  const limited = await commerceRateLimit(request, "analytics.event", 60, 60_000);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!body || !isProductEvent(body.event) || !CLIENT_PRODUCT_EVENTS.includes(body.event)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const { user, profile } = await getServerAuthContext().catch(() => ({ user: null, profile: null }));
  const role: ProductEventRole = !user ? "anonymous" : hasAdminRole(profile) ? "admin" : profile?.role === "provider" ? "provider" : "customer";
  // Huni olaylarında kimlik tutulmaz: rol yeter (KVKK: sözde-anonim kimlik bile gereksizse yazılmaz).
  trackProductEvent({ event: body.event, role, userId: null, category: body.category, district: body.district, source: body.source });
  return NextResponse.json({ ok: true }, { status: 202, headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
