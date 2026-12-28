import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// "Fuwi sohbetlerimi sil": yalnızca giriş yapmış kullanıcının KENDİ satırları; aynı köken; oran sınırı; denetim kaydı metinsiz.
const calls: { table: string; op: string; filter?: [string, unknown]; payload?: unknown }[] = [];
let currentUser: { id: string } | null = { id: "11111111-1111-4111-8111-111111111111" };
function table(name: string) {
  const chain = (op: string, payload?: unknown) => {
    const rec = { table: name, op, payload } as (typeof calls)[number];
    calls.push(rec);
    const builder = {
      eq: (col: string, val: unknown) => { rec.filter = [col, val]; return builder; },
      select: async () => ({ data: op === "delete" ? [{ id: "c1" }, { id: "c2" }] : [{ id: 7 }], error: null }),
      then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
    };
    return builder;
  };
  return { delete: () => chain("delete"), update: (p: unknown) => chain("update", p), insert: (p: unknown) => chain("insert", p) };
}
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: () => ({ from: table }) }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: async () => ({ user: currentUser }) }));
const rate = vi.fn(async () => ({ allowed: true, limit: 5, remaining: 4, resetAt: Date.now() + 1000 }));
vi.mock("@/lib/security/rateLimitRedis", () => ({ checkIdentifierRateLimitWithRedis: (...args: unknown[]) => rate(...(args as [])) }));

import { DELETE } from "@/app/api/ai-assistant/history/route";

const origin = "https://fuwu.test";
const request = (headers: Record<string, string> = {}) => new NextRequest(`${origin}/api/ai-assistant/history`, { method: "DELETE", headers: { origin, ...headers } });

describe("DELETE /api/ai-assistant/history", () => {
  beforeEach(() => { calls.length = 0; rate.mockClear(); currentUser = { id: "11111111-1111-4111-8111-111111111111" }; });

  it("kullanıcının sohbetleri silinir, geri bildirimi kişiden koparılır, denetim kaydı sayı taşır (metin yok)", async () => {
    const res = await DELETE(request());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, deleted: 2, anonymized: 1 });
    const del = calls.find(c => c.table === "ai_conversations" && c.op === "delete");
    expect(del?.filter).toEqual(["user_id", currentUser!.id]);
    const upd = calls.find(c => c.table === "ai_feedback" && c.op === "update");
    expect(upd?.filter).toEqual(["user_id", currentUser!.id]);
    expect(upd?.payload).toEqual({ user_id: null });
    const audit = calls.find(c => c.table === "audit_logs");
    expect(audit?.payload).toMatchObject({ action: "ai.history.deleted", entity_type: "user", metadata: { conversations: 2, feedback_anonymized: 1 } });
    expect(JSON.stringify(audit?.payload)).not.toMatch(/message|summary/);
  });

  it("misafir 401; başka kullanıcı için silme mümkün değil (filtre yalnızca oturumdaki kimlik)", async () => {
    currentUser = null;
    const res = await DELETE(request());
    expect(res.status).toBe(401);
    expect(calls.filter(c => c.op === "delete")).toHaveLength(0);
  });

  it("çapraz köken 403, oran sınırı 429", async () => {
    expect((await DELETE(request({ origin: "https://evil.example" }))).status).toBe(403);
    rate.mockResolvedValueOnce({ allowed: false, limit: 5, remaining: 0, resetAt: Date.now() + 1000 });
    expect((await DELETE(request())).status).toBe(429);
    expect(calls.filter(c => c.op === "delete")).toHaveLength(0);
  });
});
