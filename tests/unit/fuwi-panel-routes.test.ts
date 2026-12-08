import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { auth, rate, adminAccess, supportMessage, draft, guide, budget } = vi.hoisted(() => ({
  auth: vi.fn(),
  rate: vi.fn(),
  adminAccess: vi.fn(),
  supportMessage: vi.fn(),
  draft: vi.fn(),
  guide: vi.fn(),
  budget: vi.fn(),
}));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: auth }));
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: rate }));
vi.mock("@/lib/commerce/api", () => ({ withCommerceApi: (handler: unknown) => handler }));
vi.mock("@/services/admin", () => ({ getAdminAccess: adminAccess }));
vi.mock("@/services/admin/support", () => ({ getAdminSupportMessage: supportMessage }));
vi.mock("@/services/ai/support-assist", () => ({ draftSupportReply: draft }));
vi.mock("@/services/ai/customer-guide", () => ({ customerGuide: guide }));
vi.mock("@/lib/ai/budget", () => ({ consumeAiFeatureBudget: budget }));

import { POST as supportDraft } from "@/app/api/admin/support/draft/route";
import { GET as orderGuide } from "@/app/api/commerce/orders/[id]/guide/route";
import { AiGatewayError, requestStructuredJson } from "@/lib/ai/model-gateway";

const userId = "ad000000-0000-4000-8000-000000000001";
const orderId = "0d000000-0000-4000-8000-000000000002";
const messageId = "5e000000-0000-4000-8000-000000000003";

function orderClient(row: Record<string, unknown> | null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: row });
  return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) };
}
const postDraft = (body: unknown) => (supportDraft as unknown as (r: NextRequest) => Promise<Response>)(new NextRequest("https://www.fuwu.com.tr/api/admin/support/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const getGuide = (id: string) => (orderGuide as unknown as (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>)(new NextRequest(`https://www.fuwu.com.tr/api/commerce/orders/${id}/guide`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  rate.mockResolvedValue(null);
  budget.mockResolvedValue(true);
  auth.mockResolvedValue({ user: { id: userId }, supabase: orderClient(null) });
});

describe("admin destek taslağı uç noktası", () => {
  it("admin olmayanı reddeder ve mesajı hiç okumaz", async () => {
    adminAccess.mockResolvedValue({ ok: false });
    expect((await postDraft({ id: messageId })).status).toBe(403);
    expect(supportMessage).not.toHaveBeenCalled();
  });

  it("geçersiz kimliği ve olmayan mesajı ayırır", async () => {
    adminAccess.mockResolvedValue({ ok: true });
    expect((await postDraft({ id: "x" })).status).toBe(400);
    supportMessage.mockResolvedValue(null);
    expect((await postDraft({ id: messageId })).status).toBe(404);
  });

  it("taslağı döner, hiçbir şey göndermez", async () => {
    adminAccess.mockResolvedValue({ ok: true });
    supportMessage.mockResolvedValue({ subject: "Randevu", message: "Usta gelmedi", member: true });
    draft.mockResolvedValue({ category: "order", urgency: "high", summary: "x", reply: "Merhaba", missing: [], source: "rules" });
    const response = await postDraft({ id: messageId });
    expect(response.status).toBe(200);
    expect((await response.json()).draft.category).toBe("order");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("oran sınırına takılınca yapay zekâya gitmez", async () => {
    adminAccess.mockResolvedValue({ ok: true });
    rate.mockResolvedValue(new Response(null, { status: 429 }));
    expect((await postDraft({ id: messageId })).status).toBe(429);
    expect(draft).not.toHaveBeenCalled();
  });
});

describe("müşteri hazırlık kartı uç noktası", () => {
  const order = { customer_id: userId, service_name: "Musluk montajı", variant_name: null, scope: "x", customer_note: "y", status: "CONFIRMED" };

  it("girişsiz isteği reddeder", async () => {
    auth.mockResolvedValue({ user: null, supabase: null });
    expect((await getGuide(orderId)).status).toBe(401);
  });

  it("siparişin müşterisi değilse (usta dahil) reddeder", async () => {
    auth.mockResolvedValue({ user: { id: userId }, supabase: orderClient({ ...order, customer_id: "someone-else" }) });
    expect((await getGuide(orderId)).status).toBe(403);
    expect(guide).not.toHaveBeenCalled();
  });

  it("görünmeyen siparişi ve geçersiz kimliği 404 yapar", async () => {
    expect((await getGuide(orderId)).status).toBe(404);
    expect((await getGuide("not-a-uuid")).status).toBe(404);
  });

  it("yalnızca usta gelmeden önceki durumlarda kart üretir", async () => {
    auth.mockResolvedValue({ user: { id: userId }, supabase: orderClient({ ...order, status: "COMPLETED" }) });
    expect(await (await getGuide(orderId)).json()).toEqual({ guide: null });
    expect(guide).not.toHaveBeenCalled();
    auth.mockResolvedValue({ user: { id: userId }, supabase: orderClient(order) });
    guide.mockResolvedValue({ prepare: ["a", "b"], included: "", askedQuestions: [], source: "rules" });
    const response = await getGuide(orderId);
    expect((await response.json()).guide.prepare).toEqual(["a", "b"]);
    expect(guide).toHaveBeenCalledWith(orderId, { service_name: "Musluk montajı", variant_name: null, scope: "x", customer_note: "y" });
  });
});

describe("yapay zekâ kapısı", () => {
  const providers = [{ provider: "anthropic" as const, apiKey: "k", model: "m" }];
  const ok = () => new Response(JSON.stringify({ content: [{ type: "tool_use", name: "t", input: { ok: true } }] }), { status: 200 });

  it("site bütçesi dolunca sağlayıcıya hiç gitmez", async () => {
    budget.mockResolvedValue(false);
    const fetchImpl = vi.fn();
    await expect(requestStructuredJson({ instructions: "i", userText: "u", schema: { type: "object" }, schemaName: "t", schemaDescription: "d", maxOutputTokens: 10 }, { providers, fetchImpl, recordHealth: false })).rejects.toMatchObject({ code: "ai-budget-exhausted" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(new AiGatewayError("ai-budget-exhausted").code).toBe("ai-budget-exhausted");
  });

  it("kişisel veriyi sağlayıcıya göndermeden maskeler", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => ok());
    await requestStructuredJson({ instructions: "i", userText: "Numaram 0532 123 45 67, mail a@b.com", schema: { type: "object" }, schemaName: "t", schemaDescription: "d", maxOutputTokens: 10 }, { providers, fetchImpl, recordHealth: false }).catch(() => undefined);
    const sent = String(fetchImpl.mock.calls[0][1].body);
    expect(sent).toContain("[telefon]");
    expect(sent).not.toContain("0532");
    expect(sent).not.toContain("a@b.com");
  });
});
