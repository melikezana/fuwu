import { type NextRequest, NextResponse } from "next/server";
import { safeHandoffPath } from "@/lib/auth/handoff";
import { logWarn } from "@/lib/logger";
import { getRequestOrigin } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Uygulamadan gelen tek kullanımlık belirteçle site oturumu açılır ve istenen panel sayfasına geçilir. */
export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const token = request.nextUrl.searchParams.get("t") ?? "";
  const next = safeHandoffPath(request.nextUrl.searchParams.get("next")) ?? "/provider-dashboard";
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  if (/^[A-Za-z0-9_-]{20,200}$/.test(token)) {
    const supabase = await createSupabaseServerClient(origin);
    if (supabase) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "magiclink" });
      if (!error) return NextResponse.redirect(new URL(next, origin), { headers });
      logWarn("App handoff token rejected.", { code: error.code ?? "verify_failed" });
    }
  }
  const login = new URL("/login", origin);
  login.searchParams.set("next", next);
  return NextResponse.redirect(login, { headers });
}
