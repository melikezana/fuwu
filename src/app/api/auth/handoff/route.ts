import { NextRequest, NextResponse } from "next/server";
import { logWarn } from "@/lib/logger";
import { checkRateLimitWithRedis } from "@/lib/security/rateLimitRedis";
import { assertSameOrigin, boundRequestBody, RequestBoundaryError } from "@/lib/security/requestBoundary";
import { getRequestOrigin } from "@/lib/security/safeRedirect";
import { safeHandoffPath } from "@/lib/auth/handoff";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getServerAuthContext } from "@/services/auth/server";

/**
 * Uygulamadan siteye giriş yapmış olarak geçiş: Face ID ekleme ve Usta Paneli için ustanın ikinci kez giriş
 * yapmasına gerek kalmaz. Uygulama oturumuyla (Bearer) çağrılır; kullanıcıya özel, tek kullanımlık bir giriş
 * belirteci üretilir (e-posta gönderilmez) ve yalnızca izin verilen panel sayfalarına yönlendirilir.
 */
const noStore = { "Cache-Control": "private, no-store" };
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const raw = await boundRequestBody(request);
    const body = JSON.parse(new TextDecoder().decode(raw) || "{}") as { next?: unknown };
    const next = safeHandoffPath(body.next);
    if (!next) return NextResponse.json({ error: "invalid_selection" }, { status: 400, headers: noStore });
    const { supabase, user } = await getServerAuthContext();
    if (!supabase || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
    if (!user.email || !user.email_confirmed_at) return NextResponse.json({ error: "no_email" }, { status: 409, headers: noStore });
    const rate = await checkRateLimitWithRedis({ action: "auth:handoff", limit: 10, windowMs: 3_600_000, supabase, userId: user.id });
    if (!rate.allowed) return NextResponse.json({ error: "rate_limit" }, { status: 429, headers: noStore });
    const admin = createSupabaseServiceRoleClient();
    if (!admin) return NextResponse.json({ error: "service_unavailable" }, { status: 503, headers: noStore });
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
    const token = data?.properties?.hashed_token;
    if (error || !token || data.user?.id !== user.id) {
      logWarn("App handoff link could not be created.", { code: error?.code ?? "no_token" });
      return NextResponse.json({ error: "service_unavailable" }, { status: 503, headers: noStore });
    }
    const url = new URL("/auth/devam", getRequestOrigin(request));
    url.searchParams.set("t", token);
    url.searchParams.set("next", next);
    return NextResponse.json({ url: url.toString() }, { headers: noStore });
  } catch (error) {
    if (error instanceof RequestBoundaryError) return NextResponse.json({ error: error.code }, { status: error.status, headers: noStore });
    if (error instanceof SyntaxError) return NextResponse.json({ error: "invalid_selection" }, { status: 400, headers: noStore });
    return NextResponse.json({ error: "service_unavailable" }, { status: 503, headers: noStore });
  }
}
