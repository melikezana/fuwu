import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Müşteri kararı bildirimleri. Sahte Supabase istemcisi gerçek sorgu nesnesi gibi thenable'dır ama .catch() yoktur:
 * orderProviderUsers eskiden .catch() çağırdığı için sessizce patlıyor, ustaya giden bildirimler hiç yazılmıyordu
 * (crew e2e'de yakalandı, 30 Aralık). Bu test o hatayı kilitler.
 */
vi.mock("@/lib/logger", () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock("next/server", () => ({ after: (fn: () => void) => fn() }));
vi.mock("@/services/notifications/deliver", () => ({ deliverPush: async () => ({ invalid: [], sent: 0 }) }));
vi.mock("@/services/notifications/web-push", () => ({ sendWebPush: async () => ({ ok: true }) }));

const inserted: { user_id: string; title: string; body: string }[] = [];
let crewRow: { member_id: string; customer_decision: string } | null = null;
function chain(result: unknown) {
  const c: Record<string, unknown> = {};
  for (const k of ["select", "eq", "limit", "in", "order"]) c[k] = () => c;
  c.maybeSingle = () => ({ then: (res: (v: unknown) => unknown) => Promise.resolve({ data: result, error: null }).then(res) });
  c.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: result, error: null }).then(res);
  return c; // bilerek .catch yok
}
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: () => ({
  from: (name: string) => {
    if (name === "notifications") return { insert: (row: { user_id: string; title: string; body: string }) => { inserted.push(row); return Promise.resolve({ error: null }); } };
    if (name === "commerce_orders") return chain({ customer_id: "cust", provider_id: "prov", service_name: "Tesisat", starts_at: "2026-12-31T08:00:00Z", district_name: "Kozyatağı" });
    if (name === "providers") return chain({ user_id: "owner" });
    if (name === "order_crew_assignments") return chain(crewRow);
    if (name === "provider_team_members") return chain({ user_id: "crew" });
    return chain([]);
  },
}) }));

import { notifyCrewDecision, notifyWorkPhotoConsent } from "@/services/notifications/push";
const flush = () => new Promise(r => setTimeout(r, 30));

beforeEach(() => { inserted.length = 0; crewRow = null; });

describe("müşteri kararı bildirimleri", () => {
  it("red → yalnızca ana ustaya 'kabul etmedi' bildirimi; üyeye ve müşteriye gitmez", async () => {
    notifyCrewDecision("o1", "rejected", { name: "Ali", userId: "crew" }, "cust");
    await flush();
    expect(inserted.map(r => r.user_id)).toEqual(["owner"]);
    expect(inserted[0].title).toBe("Müşteri gelecek kişiyi kabul etmedi");
    expect(inserted[0].body).toContain("Ali");
    expect(inserted[0].body).not.toMatch(/TL|₺/);
  });

  it("onay → yalnızca üyeye 'Sana iş atandı'", async () => {
    notifyCrewDecision("o1", "approved", { name: "Ali", userId: "crew" }, "cust");
    await flush();
    expect(inserted.map(r => [r.user_id, r.title])).toEqual([["crew", "Sana iş atandı"]]);
  });

  it("onaylı atamada usta bildirimleri üyeye de gider; bekleyen atamada gitmez", async () => {
    crewRow = { member_id: "m1", customer_decision: "pending" };
    notifyWorkPhotoConsent("o1", "cust");
    await flush();
    expect(inserted.map(r => r.user_id)).toEqual(["owner"]);
    inserted.length = 0;
    crewRow = { member_id: "m1", customer_decision: "approved" };
    notifyWorkPhotoConsent("o1", "cust");
    await flush();
    expect(inserted.map(r => r.user_id).sort()).toEqual(["crew", "owner"]);
  });
});
