import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Fuwi geri bildirim ucu: aynı köken, oran sınırı, şema doğrulama; mesaj metni hiçbir koşulda yazılmaz.
const inserted: unknown[] = [];
const insert = vi.fn(async (row: unknown) => { inserted.push(row); return { error: null }; });
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: () => ({ from: () => ({ insert }) }) }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: async () => ({ user: { id: "11111111-1111-4111-8111-111111111111" } }) }));
const rate = vi.fn(async () => ({ allowed: true, limit: 20, remaining: 19, resetAt: Date.now() + 1000 }));
vi.mock("@/lib/security/rateLimitRedis", () => ({ checkIdentifierRateLimitWithRedis: (...args: unknown[]) => rate(...(args as [])) }));

import { POST } from "@/app/api/ai-assistant/feedback/route";

const origin = "https://fuwu.test";
const request = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`${origin}/api/ai-assistant/feedback`, { method: "POST", headers: { "content-type": "application/json", origin, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("POST /api/ai-assistant/feedback", () => {
  beforeEach(() => { inserted.length = 0; insert.mockClear(); rate.mockClear(); });

  it("geçerli oy yazılır; yalnızca izin verilen alanlar, metin yok", async () => {
    const res = await POST(request({ verdict: "down", reason: "yanlis_kategori", category: "plumbing", riskLevel: "LOW", knowledgeRefs: ["drain-clog", "x<script>"], conversationId: "not-a-uuid", locale: "tr", message: "GİZLİ METİN", userInput: "x" }));
    expect(res.status).toBe(200);
    expect(inserted).toHaveLength(1);
    const row = inserted[0] as Record<string, unknown>;
    expect(row).toMatchObject({ verdict: "down", reason: "yanlis_kategori", detected_category: "plumbing", risk_level: "LOW", knowledge_refs: ["drain-clog"], conversation_id: null, locale: "tr" });
    expect(JSON.stringify(row)).not.toContain("GİZLİ");
    expect(Object.keys(row)).not.toContain("message");
  });
  it("geçersiz oy / kategori / sebep reddedilir ya da temizlenir", async () => {
    expect((await POST(request({ verdict: "maybe", category: "plumbing" }))).status).toBe(400);
    expect((await POST(request({ verdict: "up", category: "cars" }))).status).toBe(400);
    expect((await POST(request("{not json"))).status).toBe(400);
    const res = await POST(request({ verdict: "up", category: "electric", reason: "DROP TABLE", riskLevel: "ULTRA" }));
    expect(res.status).toBe(200);
    expect(inserted[0]).toMatchObject({ reason: null, risk_level: null });
  });
  it("çapraz köken ve oran sınırı", async () => {
    expect((await POST(request({ verdict: "up", category: "electric" }, { origin: "https://evil.example" }))).status).toBe(403);
    rate.mockResolvedValueOnce({ allowed: false, limit: 20, remaining: 0, resetAt: Date.now() + 1000 });
    expect((await POST(request({ verdict: "up", category: "electric" }))).status).toBe(429);
    expect(insert).not.toHaveBeenCalled();
  });
  it("büyük gövde reddedilir", async () => {
    expect((await POST(request({ verdict: "up", category: "electric", pad: "x".repeat(8000) }))).status).toBe(413);
  });
});
