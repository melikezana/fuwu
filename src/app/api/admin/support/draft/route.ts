import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getAdminAccess } from "@/services/admin";
import { getAdminSupportMessage } from "@/services/admin/support";
import { getServerAuthContext } from "@/services/auth/server";
import { draftSupportReply } from "@/services/ai/support-assist";

export const dynamic = "force-dynamic";

// Fuwi destek taslağı: yalnızca admin. Mesaj sınıflanır, Türkçe yanıt taslağı döner; hiçbir şey gönderilmez
// ya da kaydedilmez. Kişisel veri sağlayıcıya gitmeden ortak kapıda maskelenir.
async function handlePOST(request: NextRequest) {
  const access = await getAdminAccess();
  if (!access.ok) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { user } = await getServerAuthContext();
  const limited = await commerceRateLimit(request, "admin.support-draft", 30, 10 * 60_000, user?.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!isUuid(id)) return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  const message = await getAdminSupportMessage(id);
  if (!message) return NextResponse.json({ error: "support_message_not_found" }, { status: 404 });
  return NextResponse.json({ draft: await draftSupportReply(message) }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
