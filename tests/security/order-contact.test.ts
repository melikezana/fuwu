import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Sipariş içi mesajlaşma, uygulama numarasıyla arama ve Fuwi yönlendirme niyetleri.
vi.mock("@/lib/logger", () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: vi.fn() }));
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: vi.fn().mockResolvedValue(null) }));
import { getServerAuthContext } from "@/services/auth/server";
import { GET as listMessages, POST as sendMessage } from "@/app/api/commerce/orders/[id]/messages/route";
import { POST as startCall } from "@/app/api/commerce/orders/[id]/call/route";
import { netgsmPhone } from "@/services/commerce/calls";
import { detectAssistantIntent } from "@/lib/ai/intents";

const auth = vi.mocked(getServerAuthContext);
const id = "60000000-0000-4000-8000-000000000001";
const ctx = { params: Promise.resolve({ id }) };
const req = (path: string, method: string, body?: unknown, origin = "https://fuwu.test") => new NextRequest(`https://fuwu.test/api/commerce/orders/${id}${path}`, { method, headers: { origin, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const signedIn = (rpc: ReturnType<typeof vi.fn>) => auth.mockResolvedValue({ user: { id: "60000000-0000-4000-8000-000000000002" }, supabase: { rpc }, profile: null, error: null, isConfigured: true } as unknown as Awaited<ReturnType<typeof getServerAuthContext>>);
beforeEach(() => { auth.mockResolvedValue({ user: null, profile: null, supabase: null, error: null, isConfigured: true }); vi.unstubAllEnvs(); });

describe("order chat", () => {
  it("requires a session and a non-empty message before any database call", async () => {
    expect((await listMessages(req("/messages", "GET"), ctx)).status).toBe(401);
    const rpc = vi.fn(); signedIn(rpc);
    expect((await sendMessage(req("/messages", "POST", { body: "   " }), ctx)).status).toBe(400);
    expect((await sendMessage(req("/messages", "POST", { body: "x".repeat(1001) }), ctx)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("sends through the participant-checked RPC and maps closed chats", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { id: "m1", side: "customer", body: "Merhaba", created_at: "2026-12-02T10:00:00Z", read: false, redacted: false }, error: null }); signedIn(rpc);
    const ok = await sendMessage(req("/messages", "POST", { body: "Merhaba" }), ctx);
    expect(ok.status).toBe(201); expect(rpc).toHaveBeenCalledWith("order_chat_send", { p_order_id: id, p_body: "Merhaba" });
    signedIn(vi.fn().mockResolvedValue({ data: { error: "chat_closed" }, error: null }));
    const closed = await sendMessage(req("/messages", "POST", { body: "Merhaba" }), ctx);
    expect(closed.status).toBe(409); expect((await closed.json()).error).toBe("chat_closed");
  });
  it("rejects cross-site posts", async () => {
    signedIn(vi.fn());
    expect((await sendMessage(req("/messages", "POST", { body: "Merhaba" }, "https://evil.test"), ctx)).status).toBe(403);
  });
});

describe("calls through the FUWU number", () => {
  it("never calls the telephony provider when it is not configured and never returns numbers", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    signedIn(vi.fn().mockResolvedValue({ data: { request_id: "60000000-0000-4000-8000-000000000003", side: "customer" }, error: null }));
    const response = await startCall(req("/call", "POST", {}), ctx);
    const data = await response.json();
    expect(response.status).toBe(503); expect(data.error).toBe("service_unavailable");
    expect(JSON.stringify(data)).not.toMatch(/5\d{9}/);
    expect(fetchSpy).not.toHaveBeenCalledWith(expect.stringContaining("netgsm"), expect.anything());
    fetchSpy.mockRestore();
  });
  it("maps database refusals (closed order, rate limit, not a participant)", async () => {
    signedIn(vi.fn().mockResolvedValue({ data: { error: "rate_limit" }, error: null }));
    expect((await startCall(req("/call", "POST", {}), ctx)).status).toBe(429);
    signedIn(vi.fn().mockResolvedValue({ data: null, error: { code: "42501", message: "transition_forbidden" } }));
    expect((await startCall(req("/call", "POST", {}), ctx)).status).toBe(403);
  });
  it("normalises Turkish mobile numbers and rejects anything else", () => {
    expect(netgsmPhone("+90 532 123 45 67")).toBe("5321234567");
    expect(netgsmPhone("0532-123-4567")).toBe("5321234567");
    expect(netgsmPhone("0212 123 45 67")).toBeNull();
    expect(netgsmPhone(null)).toBeNull();
  });
});

describe("Fuwi guided intents", () => {
  it("routes 'usta olmak istiyorum' to the provider application flow without the model", () => {
    for (const text of ["Usta olmak istiyorum", "FUWU'da hizmet vermek istiyorum", "usta başvurusu nasıl yapılır", "Fuwu'da çalışmak istiyorum"]) {
      const intent = detectAssistantIntent(text);
      expect(intent?.action.type, text).toBe("provider_application");
      // Kısa ve nokta atışı: adımlar tek tek sorulur, ilk cevapta liste yok.
      expect(intent?.analysis.summary).toMatch(/Face ID/);
      expect(intent?.analysis.followUpQuestions).toEqual(["Hangi işi yapıyorsun?"]);
    }
    expect(detectAssistantIntent("Siparişim nerede?")?.action.type).toBe("orders");
    expect(detectAssistantIntent("Mutfak lavabosu su sızdırıyor")).toBeNull();
  });
});
