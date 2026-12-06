import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { auth, rpc, signOut, admin, rate } = vi.hoisted(() => ({
  auth: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
  admin: vi.fn(),
  rate: vi.fn(),
}));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: auth }));
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: admin }));
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: rate }));
vi.mock("@/lib/commerce/api", () => ({ withCommerceApi: (handler: unknown) => handler }));

import { POST } from "@/app/api/account/delete/route";
import { ACCOUNT_DELETE_CONFIRMATION } from "@/lib/account/deletion";

const userId = "ad000000-0000-4000-8000-000000000001";
const call = (body: unknown, origin?: string) =>
  (POST as unknown as (request: NextRequest) => Promise<Response>)(new NextRequest("https://www.fuwu.com.tr/api/account/delete", {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
    body: JSON.stringify(body),
  }));

function adminClient(overrides: { deleteError?: unknown; banError?: unknown } = {}) {
  const deleteUser = vi.fn().mockResolvedValue({ error: overrides.deleteError ?? null });
  const updateUserById = vi.fn().mockResolvedValue({ error: overrides.banError ?? null });
  const list = vi.fn().mockResolvedValue({ data: [{ name: "a.jpg" }] });
  const remove = vi.fn().mockResolvedValue({ error: null });
  return { client: { auth: { admin: { deleteUser, updateUserById } }, storage: { from: () => ({ list, remove }) } }, deleteUser, updateUserById, remove };
}

beforeEach(() => {
  vi.clearAllMocks();
  rate.mockResolvedValue(null);
  signOut.mockResolvedValue({ error: null });
  auth.mockResolvedValue({ user: { id: userId }, supabase: { rpc, auth: { signOut } } });
});

describe("account deletion route", () => {
  it("rejects a foreign origin before touching the session", async () => {
    const response = await call({ confirm: ACCOUNT_DELETE_CONFIRMATION }, "https://evil.example");
    expect(response.status).toBe(403);
    expect(auth).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    auth.mockResolvedValue({ user: null, supabase: null });
    expect((await call({ confirm: ACCOUNT_DELETE_CONFIRMATION })).status).toBe(401);
  });

  it("requires the explicit confirmation text", async () => {
    const response = await call({ confirm: true });
    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("stops before any change when the server key is missing", async () => {
    admin.mockReturnValue(null);
    expect((await call({ confirm: ACCOUNT_DELETE_CONFIRMATION })).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains active orders without closing the account", async () => {
    const tools = adminClient();
    admin.mockReturnValue(tools.client);
    rpc.mockResolvedValue({ data: { ok: false, error: "active_orders", count: 1 }, error: null });
    const response = await call({ confirm: ACCOUNT_DELETE_CONFIRMATION });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("active_orders");
    expect(tools.deleteUser).not.toHaveBeenCalled();
    expect(tools.updateUserById).not.toHaveBeenCalled();
  });

  it("erases the login when no records must be kept", async () => {
    const tools = adminClient();
    admin.mockReturnValue(tools.client);
    rpc.mockResolvedValue({ data: { ok: true, mode: "erase" }, error: null });
    const response = await call({ confirm: ACCOUNT_DELETE_CONFIRMATION });
    expect(await response.json()).toEqual({ ok: true, mode: "erase" });
    expect(rpc).toHaveBeenCalledWith("account_close_self", { p_confirm: ACCOUNT_DELETE_CONFIRMATION });
    expect(tools.deleteUser).toHaveBeenCalledWith(userId);
    expect(tools.remove).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("falls back to a permanent ban when the login cannot be erased", async () => {
    const tools = adminClient({ deleteError: { message: "foreign key" } });
    admin.mockReturnValue(tools.client);
    rpc.mockResolvedValue({ data: { ok: true, mode: "erase" }, error: null });
    expect(await (await call({ confirm: ACCOUNT_DELETE_CONFIRMATION })).json()).toEqual({ ok: true, mode: "retain" });
    expect(tools.updateUserById).toHaveBeenCalledWith(userId, expect.objectContaining({ ban_duration: expect.any(String), user_metadata: {} }));
  });

  it("keeps order records and closes the login when retention applies", async () => {
    const tools = adminClient();
    admin.mockReturnValue(tools.client);
    rpc.mockResolvedValue({ data: { ok: true, mode: "retain" }, error: null });
    expect(await (await call({ confirm: ACCOUNT_DELETE_CONFIRMATION })).json()).toEqual({ ok: true, mode: "retain" });
    expect(tools.deleteUser).not.toHaveBeenCalled();
    expect(tools.updateUserById).toHaveBeenCalled();
  });
});
