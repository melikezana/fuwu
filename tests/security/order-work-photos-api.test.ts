import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/logger", () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: vi.fn() }));
const { rate, service, consentPush } = vi.hoisted(() => ({
  rate: vi.fn(),
  consentPush: vi.fn(),
  service: { addWorkPhoto: vi.fn(), giveConsent: vi.fn(), revokeConsent: vi.fn(), removeWorkPhoto: vi.fn(), saveWorkNote: vi.fn(), loadWorkLog: vi.fn() },
}));
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: rate }));
vi.mock("@/services/commerce/work-photos", async importOriginal => {
  const actual = await importOriginal<typeof import("@/services/commerce/work-photos")>();
  return { ...actual, ...service };
});
vi.mock("@/services/notifications/push", () => ({ notifyWorkPhotoConsent: consentPush }));

import { getServerAuthContext } from "@/services/auth/server";
import { GET, POST } from "@/app/api/commerce/orders/[id]/photos/route";

const auth = vi.mocked(getServerAuthContext);
const ORDER = "40000000-0000-4000-8000-000000000001";
const CUSTOMER = "50000000-0000-4000-8000-000000000001";
const PROVIDER_USER = "50000000-0000-4000-8000-000000000002";
const params = Promise.resolve({ id: ORDER });
const post = (body: unknown, origin = "https://fuwu.test") =>
  POST(new NextRequest(`https://fuwu.test/api/commerce/orders/${ORDER}/photos`, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }), { params });
const get = () => GET(new NextRequest(`https://fuwu.test/api/commerce/orders/${ORDER}/photos`), { params });

// 1x1 JPEG (gerçek sihirli bayt), istemcinin göndereceği veri bağlantısı biçiminde.
const JPEG = "data:image/jpeg;base64," + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(80, 0x10), Buffer.from([0xff, 0xd9])]).toString("base64");

function signedIn(userId: string, order: { customer_id: string; status: string; service_completed_at?: string | null } | null, crewView: unknown = null) {
  const db = {
    from: vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: order, error: null }) }) }) })),
    rpc: vi.fn(async () => ({ data: crewView, error: null })),
  };
  auth.mockResolvedValue({ user: { id: userId }, supabase: db, profile: null, error: null, isConfigured: true } as unknown as Awaited<ReturnType<typeof getServerAuthContext>>);
  return db;
}
const asCustomer = (status = "IN_PROGRESS", completed: string | null = null) => signedIn(CUSTOMER, { customer_id: CUSTOMER, status, service_completed_at: completed });
const asProvider = (status = "IN_PROGRESS", completed: string | null = null) => signedIn(PROVIDER_USER, { customer_id: CUSTOMER, status, service_completed_at: completed });

beforeEach(() => {
  vi.clearAllMocks();
  rate.mockResolvedValue(null);
  auth.mockResolvedValue({ user: null, profile: null, supabase: null, error: null, isConfigured: true } as unknown as Awaited<ReturnType<typeof getServerAuthContext>>);
  service.loadWorkLog.mockResolvedValue({ consent: { given: false, at: null, revoked: false }, note: { text: null, at: null }, photos: [], limits: { perPhase: 2, noteMax: 140, retentionDays: 30 } });
  service.addWorkPhoto.mockResolvedValue({ id: "p1", phase: "start", url: "https://signed.test/p1", created_at: "2026-12-29T10:00:00Z", mine: true });
  service.saveWorkNote.mockResolvedValue("Batarya değişti, sızıntı testi yapıldı");
  service.revokeConsent.mockResolvedValue({ deleted: 2 });
});

describe("iş fotoğrafları API — yetki ve KVKK izni (service role tablolar istemciye kapalı; yetki burada çözülür)", () => {
  it("oturum yoksa 401; başka kökenden gelen POST 403", async () => {
    expect((await get()).status).toBe(401);
    expect((await post({ action: "consent" })).status).toBe(401);
    asCustomer();
    expect((await post({ action: "consent" }, "https://evil.test")).status).toBe(403);
  });

  it("siparişin tarafı olmayan kullanıcı siparişi göremez (RLS boş döner → 404), ekip üyesi crew_order_view ile görür", async () => {
    signedIn("50000000-0000-4000-8000-000000000009", null);
    expect((await get()).status).toBe(404);
    signedIn("50000000-0000-4000-8000-000000000009", null, { order: { status: "IN_PROGRESS", service_completed_at: null } });
    const response = await get();
    expect(response.status).toBe(200);
    expect((await response.json()).role).toBe("crew");
  });

  it("izni yalnızca müşteri verir ve geri alır; usta veremez", async () => {
    asProvider();
    expect((await post({ action: "consent" })).status).toBe(403);
    expect((await post({ action: "revoke" })).status).toBe(403);
    expect(service.giveConsent).not.toHaveBeenCalled();
    asCustomer("CONFIRMED");
    expect((await post({ action: "consent" })).status).toBe(200);
    expect(service.giveConsent).toHaveBeenCalledWith(ORDER, CUSTOMER);
    expect(consentPush).toHaveBeenCalledWith(ORDER, CUSTOMER);
    expect((await post({ action: "revoke" })).status).toBe(200);
    expect(service.revokeConsent).toHaveBeenCalledWith(ORDER, CUSTOMER);
  });

  it("izin tamamlanmış/iptal siparişte verilemez", async () => {
    asCustomer("COMPLETED");
    expect((await post({ action: "consent" })).status).toBe(403);
    asCustomer("CANCELLED");
    expect((await post({ action: "consent" })).status).toBe(403);
    expect(service.giveConsent).not.toHaveBeenCalled();
  });

  it("fotoğrafı ve notu yalnızca usta/ekip ekler, yalnızca iş sürerken; müşteri ekleyemez", async () => {
    asCustomer();
    expect((await post({ action: "photo", phase: "start", photo: JPEG })).status).toBe(403);
    expect((await post({ action: "note", text: "Batarya değişti" })).status).toBe(403);
    asProvider("CONFIRMED");
    expect((await post({ action: "photo", phase: "start", photo: JPEG })).status).toBe(403);
    expect(service.addWorkPhoto).not.toHaveBeenCalled();
    asProvider();
    const ok = await post({ action: "photo", phase: "start", photo: JPEG });
    expect(ok.status).toBe(200);
    expect(service.addWorkPhoto).toHaveBeenCalledWith(ORDER, "start", PROVIDER_USER, expect.objectContaining({ mime: "image/jpeg" }));
    expect((await post({ action: "note", text: "Batarya değişti, sızıntı testi yapıldı" })).status).toBe(200);
    expect(service.saveWorkNote).toHaveBeenCalledWith(ORDER, PROVIDER_USER, "Batarya değişti, sızıntı testi yapıldı");
  });

  it("usta 'bitti' dedikten sonra başlangıç fotoğrafı eklenemez (409), bitiş fotoğrafı eklenebilir", async () => {
    asProvider("IN_PROGRESS", "2026-12-29T10:00:00Z");
    expect((await post({ action: "photo", phase: "start", photo: JPEG })).status).toBe(409);
    expect((await post({ action: "photo", phase: "finish", photo: JPEG })).status).toBe(200);
  });

  it("sihirli baytı uymayan, veri bağlantısı olmayan ya da bilinmeyen aşamalı fotoğraf reddedilir; hizmet hiç çağrılmaz", async () => {
    asProvider();
    expect((await post({ action: "photo", phase: "start", photo: "data:image/png;base64," + Buffer.alloc(100, 1).toString("base64") })).status).toBe(400);
    expect((await post({ action: "photo", phase: "start", photo: "https://evil.test/x.jpg" })).status).toBe(400);
    expect((await post({ action: "photo", phase: "middle", photo: JPEG })).status).toBe(400);
    expect((await post({ action: "photo", phase: "start" })).status).toBe(400);
    expect(service.addWorkPhoto).not.toHaveBeenCalled();
  });

  it("hizmet hatalarını güvenli kodlara çevirir: izin yok 409, aşama dolu 409, işlenemedi 422, not geçersiz 400", async () => {
    const { WorkPhotoFailure } = await import("@/services/commerce/work-photos");
    asProvider();
    for (const [code, status] of [["consent_required", 409], ["phase_full", 409], ["image_processing_failed", 422], ["storage_unavailable", 503]] as const) {
      service.addWorkPhoto.mockRejectedValueOnce(new WorkPhotoFailure(code));
      const response = await post({ action: "photo", phase: "finish", photo: JPEG });
      expect(response.status).toBe(status);
      expect((await response.json()).error).toBe(code);
    }
    service.saveWorkNote.mockRejectedValueOnce(new WorkPhotoFailure("note_invalid"));
    expect((await post({ action: "note", text: "x" })).status).toBe(400);
    service.removeWorkPhoto.mockRejectedValueOnce(new WorkPhotoFailure("photo_not_found"));
    expect((await post({ action: "remove_photo", photoId: "40000000-0000-4000-8000-0000000000aa" })).status).toBe(404);
  });

  it("oran sınırı aşılınca hizmet çağrılmaz", async () => {
    asProvider();
    rate.mockResolvedValueOnce(new Response(JSON.stringify({ error: "rate_limit" }), { status: 429 }));
    expect((await post({ action: "note", text: "Batarya değişti" })).status).toBe(429);
    expect(service.saveWorkNote).not.toHaveBeenCalled();
  });
});
