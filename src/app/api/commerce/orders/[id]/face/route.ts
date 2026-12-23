import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { createEmailReauthIntent, currentStartVerification, PasskeyError, startOptions, verifyStart, verifyStartByEmail } from "@/services/trust/passkeys";

// İşe başlamadan önce ustanın Face ID / parmak izi onayı (Martı TAG kalıbı).
// Onay 10 dakika geçerlidir; kapı kodu doğrulanınca tüketilir (commerce_transition_order).
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "commerce.order.face", 15, 60_000, user.id);
  if (limited) return limited;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isUuid(id) || !body || !["options", "verify", "email-intent", "email"].includes(body.step)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  try {
    if (body.step === "options") return NextResponse.json({ options: await startOptions(request, user.id, id) });
    // Yedek yol: önce niyet (sipariş + amaç + kullanıcı), sonra e-posta koduyla yeniden giriş; sunucu sırayı ve süreyi doğrular.
    if (body.step === "email-intent") return NextResponse.json(await createEmailReauthIntent(user.id, id));
    if (body.step === "email") return NextResponse.json(await verifyStartByEmail(user.id, id));
    if (!body.response || typeof body.response !== "object") return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    return NextResponse.json(await verifyStart(request, user.id, id, body.response));
  } catch (error) {
    return NextResponse.json({ error: error instanceof PasskeyError ? error.code : "service_unavailable" }, { status: error instanceof PasskeyError && error.code !== "service_unavailable" ? 409 : 503 });
  }
}

async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "commerce.order.face", 15, 60_000, user.id);
  if (limited) return limited;
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  try {
    return NextResponse.json(await currentStartVerification(user.id, id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof PasskeyError ? error.code : "service_unavailable" }, { status: error instanceof PasskeyError && error.code !== "service_unavailable" ? 409 : 503 });
  }
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
