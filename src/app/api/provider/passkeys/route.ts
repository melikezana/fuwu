import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { cleanLabel, listDevices, PasskeyError, registerDevice, registrationOptions, revokeDevice } from "@/services/trust/passkeys";

// Usta profilindeki Face ID / parmak izi cihazları: listele, bu cihazı ekle, kaldır.
const fail = (error: unknown) => NextResponse.json({ error: error instanceof PasskeyError ? error.code : "service_unavailable" }, { status: error instanceof PasskeyError && error.code !== "service_unavailable" ? 409 : 503 });

async function handleGET() {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try { return NextResponse.json({ devices: await listDevices(user.id) }); } catch (error) { return fail(error); }
}

async function handlePOST(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.passkey", 20, 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const label = cleanLabel(body?.label);
  if (!body || !label || !["options", "verify"].includes(body.step)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  try {
    if (body.step === "options") return NextResponse.json({ options: await registrationOptions(request, user.id, label) });
    if (!body.response || typeof body.response !== "object") return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    return NextResponse.json({ device: await registerDevice(request, user.id, label, body.response) });
  } catch (error) { return fail(error); }
}

async function handleDELETE(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.passkey", 20, 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  if (!body || !isUuid(body.id)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  try { await revokeDevice(user.id, body.id); return NextResponse.json({ ok: true }); } catch (error) { return fail(error); }
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
export const DELETE = withCommerceApi(handleDELETE);
