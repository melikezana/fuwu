import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: vi.fn() }));
vi.mock("@/lib/security/rateLimitRedis", () => ({ checkRateLimitWithRedis: vi.fn() }));
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: vi.fn() }));
import { getServerAuthContext } from "@/services/auth/server";
import { checkRateLimitWithRedis } from "@/lib/security/rateLimitRedis";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeHandoffPath } from "@/lib/auth/handoff";
import { POST as handoff } from "@/app/api/auth/handoff/route";
import { GET as devam } from "@/app/auth/devam/route";
import { GET as onboardingState, POST as onboardingDocument } from "@/app/api/provider-onboarding/route";

// Uygulamadan siteye giriş yapmış geçiş: yalnızca oturum sahibine, yalnızca panel sayfalarına, tek kullanımlık belirteçle.
const auth = vi.mocked(getServerAuthContext);
const limit = vi.mocked(checkRateLimitWithRedis);
const admin = vi.mocked(createSupabaseServiceRoleClient);
const server = vi.mocked(createSupabaseServerClient);
const userId = "ab000000-0000-4000-8000-000000000001";
const token = "a".repeat(56);
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest("https://www.fuwu.com.tr/api/auth/handoff", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
function signedIn(user: Record<string, unknown> | null) {
  auth.mockResolvedValue({ user, supabase: user ? {} : null } as unknown as Awaited<ReturnType<typeof getServerAuthContext>>);
}
function generator(result: { data: unknown; error: unknown }) {
  const generateLink = vi.fn().mockResolvedValue(result);
  admin.mockReturnValue({ auth: { admin: { generateLink } } } as unknown as ReturnType<typeof createSupabaseServiceRoleClient>);
  return generateLink;
}
beforeEach(() => { auth.mockReset(); limit.mockReset(); admin.mockReset(); server.mockReset(); limit.mockResolvedValue({ allowed: true, limit: 10, remaining: 9, resetAt: 0 }); });

describe("app → site handoff", () => {
  it("only allows panel pages as the destination", () => {
    expect(safeHandoffPath("/provider-dashboard/profile#face-id")).toBe("/provider-dashboard/profile#face-id");
    expect(safeHandoffPath("/orders/123")).toBe("/orders/123");
    for (const bad of ["//evil.test", "https://evil.test", "/admin", "/provider-dashboardx", "/\\evil", "javascript:alert(1)", 5, null]) expect(safeHandoffPath(bad), String(bad)).toBeNull();
  });

  it("requires a signed-in user with a confirmed email and never sends mail", async () => {
    signedIn(null);
    expect((await handoff(req({ next: "/provider-dashboard" }))).status).toBe(401);
    signedIn({ id: userId, email: null });
    expect((await handoff(req({ next: "/provider-dashboard" }))).status).toBe(409);
    expect(admin).not.toHaveBeenCalled();
  });

  it("returns a one-time site link for the caller's own account", async () => {
    signedIn({ id: userId, email: "usta@example.com", email_confirmed_at: "2026-12-01" });
    const generateLink = generator({ data: { user: { id: userId }, properties: { hashed_token: token } }, error: null });
    const response = await handoff(req({ next: "/provider-dashboard/profile#face-id" }));
    expect(response.status).toBe(200);
    const url = new URL((await response.json()).url);
    expect(url.origin + url.pathname).toBe("https://www.fuwu.com.tr/auth/devam");
    expect(url.searchParams.get("t")).toBe(token);
    expect(url.searchParams.get("next")).toBe("/provider-dashboard/profile#face-id");
    expect(generateLink).toHaveBeenCalledWith({ type: "magiclink", email: "usta@example.com" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("refuses foreign destinations, other accounts' tokens, cross-site calls and floods", async () => {
    signedIn({ id: userId, email: "usta@example.com", email_confirmed_at: "2026-12-01" });
    expect((await handoff(req({ next: "https://evil.test" }))).status).toBe(400);
    generator({ data: { user: { id: "someone-else" }, properties: { hashed_token: token } }, error: null });
    expect((await handoff(req({ next: "/orders" }))).status).toBe(503);
    expect((await handoff(req({ next: "/orders" }, { origin: "https://evil.test" }))).status).toBe(403);
    limit.mockResolvedValue({ allowed: false, limit: 10, remaining: 0, resetAt: 0 });
    expect((await handoff(req({ next: "/orders" }))).status).toBe(429);
  });

  it("opens the session only with a valid token and falls back to login otherwise", async () => {
    const verifyOtp = vi.fn().mockResolvedValue({ error: null });
    server.mockResolvedValue({ auth: { verifyOtp } } as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>);
    const ok = await devam(new NextRequest(`https://www.fuwu.com.tr/auth/devam?t=${token}&next=%2Fprovider-dashboard%2Fprofile`));
    expect(ok.headers.get("location")).toBe("https://www.fuwu.com.tr/provider-dashboard/profile");
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: token, type: "magiclink" });
    expect(ok.headers.get("referrer-policy")).toBe("no-referrer");
    const evil = await devam(new NextRequest(`https://www.fuwu.com.tr/auth/devam?t=${token}&next=https%3A%2F%2Fevil.test`));
    expect(evil.headers.get("location")).toBe("https://www.fuwu.com.tr/provider-dashboard");
    verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    const expired = await devam(new NextRequest(`https://www.fuwu.com.tr/auth/devam?t=${token}&next=%2Forders`));
    expect(expired.headers.get("location")).toBe("https://www.fuwu.com.tr/login?next=%2Forders");
    const malformed = await devam(new NextRequest("https://www.fuwu.com.tr/auth/devam?t=%3Cscript%3E"));
    expect(malformed.headers.get("location")).toContain("/login");
  });

  it("app onboarding endpoints require the user's own session and bound document size", async () => {
    signedIn(null);
    expect((await onboardingState()).status).toBe(401);
    const big = new NextRequest("https://www.fuwu.com.tr/api/provider-onboarding", { method: "POST", headers: { "content-length": String(7 * 1024 * 1024) }, body: "x" });
    expect((await onboardingDocument(big)).status).toBe(413);
    const cross = new NextRequest("https://www.fuwu.com.tr/api/provider-onboarding", { method: "POST", headers: { origin: "https://evil.test" }, body: "x" });
    expect((await onboardingDocument(cross)).status).toBe(403);
  });
});
