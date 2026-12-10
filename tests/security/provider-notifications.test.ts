import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { providerCancelledText, sendProviderCancellationSms } from "@/services/commerce/provider-order-sms";
import { awaitingConfirmationPush, orderStatusPush, providerEventForStatus, providerEventPush } from "@/services/notifications/push";

const orderId = "7f0c3b2e-4d1a-4c55-9a0e-1b2c3d4e5f60";
type State = { claims: Set<string>; order: Record<string, unknown> | null; provider: Record<string, unknown> | null };

function fakeDb(state: State) {
  const single = (data: unknown) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error: null }) }) }) });
  return {
    from(table: string) {
      if (table === "order_sms_dispatches") return {
        insert: async (row: { order_id: string; event: string }) => {
          const key = `${row.order_id}:${row.event}`;
          if (state.claims.has(key)) return { error: { code: "23505", message: "duplicate key" } };
          state.claims.add(key);
          return { error: null };
        },
        delete: () => ({ eq: (_c: string, id: string) => ({ eq: async (_e: string, event: string) => { state.claims.delete(`${id}:${event}`); return { error: null }; } }) }),
      };
      if (table === "commerce_orders") return single(state.order);
      if (table === "providers") return single(state.provider);
      throw new Error(`unexpected table ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

describe("ustaya bildirimler", () => {
  it("yeni randevu, iptal, sorun, onay ve kapı kodu: kişisel veri yok, panel yoluna açılır", () => {
    const order = { service_name: "Klima bakımı", starts_at: "2026-12-15T11:00:00Z", district_name: "Kadıköy" };
    const fresh = providerEventPush("new_order", order, orderId);
    expect(fresh.title).toBe("Yeni randevun var");
    expect(fresh.body).toContain("Klima bakımı");
    expect(fresh.body).toContain("Kadıköy");
    expect(fresh.body).toContain("14:00");
    expect(fresh.data.path).toBe(`/usta-is/${orderId}`);
    for (const event of ["cancelled", "disputed", "confirmed", "code_ready", "customer_message"] as const) {
      const message = providerEventPush(event, order, orderId);
      expect(message.title.length).toBeGreaterThan(3);
      expect(JSON.stringify(message)).not.toMatch(/\+90|@|adres/i);
    }
  });
  it("müşterinin işleminden ustanın olayı türer; ustayı ilgilendirmeyen durumda gönderilmez", () => {
    expect(providerEventForStatus("CANCELLED")).toBe("cancelled");
    expect(providerEventForStatus("REFUND_PENDING")).toBe("cancelled");
    expect(providerEventForStatus("DISPUTED")).toBe("disputed");
    expect(providerEventForStatus("COMPLETED")).toBe("confirmed");
    expect(providerEventForStatus("PROVIDER_ON_THE_WAY")).toBeNull();
  });
  it("usta işi bitirdi dediğinde müşteriye 'iş başladı' değil 'onayla' gider", () => {
    expect(awaitingConfirmationPush("Boya", orderId).title).toBe("Usta işi bitirdi");
    expect(orderStatusPush("IN_PROGRESS", "Boya", orderId)?.title).toBe("İş başladı");
  });
});

describe("ustaya iptal SMS'i", () => {
  const now = Date.parse("2026-12-15T08:00:00Z");
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.stubEnv("SMS_PROVIDER", "netgsm");
    vi.stubEnv("NETGSM_USERCODE", "u");
    vi.stubEnv("NETGSM_PASSWORD", "p");
    vi.stubEnv("NETGSM_HEADER", "FUWU");
    fetchMock = vi.fn(async () => Response.json({ code: "00", jobid: "1" }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  const base = { status: "CANCELLED", provider_id: "p1", service_name: "Klima bakımı", district_name: "Kadıköy" };
  it("24 saat içindeki iptalde bir kez gönderir", async () => {
    const state: State = { claims: new Set(), order: { ...base, starts_at: "2026-12-15T11:00:00Z" }, provider: { phone: "0555 123 45 67" } };
    expect(await sendProviderCancellationSms(fakeDb(state), orderId, now)).toBe("sent");
    expect(await sendProviderCancellationSms(fakeDb(state), orderId, now)).toBe("skipped");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as { messages: { msg: string; no: string }[] };
    expect(body.messages[0].no).toBe("5551234567");
    expect(body.messages[0].msg).toContain("iptal edildi");
  });
  it("uzak tarihli ya da iptal edilmemiş siparişte göndermez", async () => {
    const far: State = { claims: new Set(), order: { ...base, starts_at: "2026-12-20T11:00:00Z" }, provider: { phone: "05551234567" } };
    expect(await sendProviderCancellationSms(fakeDb(far), orderId, now)).toBe("skipped");
    const active: State = { claims: new Set(), order: { ...base, status: "CONFIRMED", starts_at: "2026-12-15T11:00:00Z" }, provider: { phone: "05551234567" } };
    expect(await sendProviderCancellationSms(fakeDb(active), orderId, now)).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("Netgsm hata verirse kaydı geri alır (sonra yeniden denenebilir)", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ code: "30" }, { status: 406 }));
    const state: State = { claims: new Set(), order: { ...base, starts_at: "2026-12-15T11:00:00Z" }, provider: { phone: "05551234567" } };
    expect(await sendProviderCancellationSms(fakeDb(state), orderId, now)).toBe("failed");
    expect(state.claims.size).toBe(0);
  });
  it("metin tek SMS'e sığar", () => {
    expect(providerCancelledText({ service_name: "Klima bakımı ve gaz dolumu tam paket", starts_at: "2026-12-15T11:00:00Z", district_name: "Kadıköy" }).length).toBeLessThanOrEqual(160);
  });
});
