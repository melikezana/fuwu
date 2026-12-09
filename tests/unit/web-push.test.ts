import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { auth, rate, serviceRole } = vi.hoisted(() => ({ auth: vi.fn(), rate: vi.fn(), serviceRole: vi.fn() }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: auth }));
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: rate }));
vi.mock("@/lib/commerce/api", () => ({ withCommerceApi: (handler: unknown) => handler }));
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: serviceRole }));

import { isAllowedPushEndpoint, sendWebPush, validSubscription, webPushKeys } from "@/services/notifications/web-push";
import { orderStatusPush, webPathFor } from "@/services/notifications/push";
import { POST } from "@/app/api/account/web-push/route";

const p256dh = "B".repeat(87);
const authKey = "a".repeat(22);
const fcm = "https://fcm.googleapis.com/fcm/send/abc123";

describe("web bildirim aboneliği", () => {
  it("yalnızca bilinen tarayıcı bildirim servislerine izin verir (SSRF)", () => {
    expect(isAllowedPushEndpoint(fcm)).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QX")).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://169.254.169.254/latest", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com.evil.com/x", "https://fcm.googleapis.com:8443/x", "https://user@fcm.googleapis.com/x", "not a url"]) expect(isAllowedPushEndpoint(bad)).toBe(false);
  });

  it("anahtar biçimini doğrular", () => {
    expect(validSubscription({ endpoint: fcm, keys: { p256dh, auth: authKey } })).toEqual({ endpoint: fcm, p256dh, auth: authKey });
    expect(validSubscription({ endpoint: fcm, keys: { p256dh: "x", auth: authKey } })).toBeNull();
    expect(validSubscription({ endpoint: "https://evil.example/x", keys: { p256dh, auth: authKey } })).toBeNull();
  });

  it("anahtar yoksa özellik kapalı", () => {
    expect(webPushKeys({})).toBeNull();
    expect(webPushKeys({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "p", VAPID_PRIVATE_KEY: "s" })).toMatchObject({ subject: "mailto:fuwuhizmet@gmail.com" });
  });

  it("gönderir, biten aboneliği silinmek üzere döner; sipariş sayfasına açılır", async () => {
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 })).mockRejectedValueOnce(Object.assign(new Error("busy"), { statusCode: 500 }));
    const message = orderStatusPush("PROVIDER_ON_THE_WAY", "Kapı açma", "0d000000-0000-4000-8000-000000000002")!;
    const subs = ["a", "b", "c"].map(x => ({ endpoint: `${fcm}${x}`, p256dh, auth: authKey }));
    const result = await sendWebPush(subs, { title: message.title, body: message.body, path: webPathFor(message) }, { send, keys: { publicKey: "p", privateKey: "s", subject: "mailto:x@y.z" } });
    expect(result).toEqual({ expired: [`${fcm}b`], sent: 1 });
    expect(JSON.parse(send.mock.calls[0][1])).toEqual({ title: "Ustan yola çıktı", body: message.body, path: "/orders/0d000000-0000-4000-8000-000000000002" });
    expect(await sendWebPush(subs, { title: "t", body: "b", path: "/orders" }, { send, keys: null })).toEqual({ expired: [], sent: 0 });
  });
});

describe("web bildirim uç noktası", () => {
  const userId = "ad000000-0000-4000-8000-000000000001";
  const call = (body: unknown) => POST(new NextRequest("https://www.fuwu.com.tr/api/account/web-push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) as never);
  const upsert = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "p");
    vi.stubEnv("VAPID_PRIVATE_KEY", "s");
    rate.mockResolvedValue(null);
    auth.mockResolvedValue({ user: { id: userId } });
    upsert.mockResolvedValue({ error: null });
    serviceRole.mockReturnValue({ from: () => ({ upsert, select: () => ({ eq: () => ({ order: async () => ({ data: [] }) }) }), delete: () => ({ in: vi.fn() }) }) });
  });

  it("girişsizi, kötü uç noktayı ve anahtarsız kurulumu reddeder", async () => {
    auth.mockResolvedValue({ user: null });
    expect((await call({ endpoint: fcm, keys: { p256dh, auth: authKey } })).status).toBe(401);
    auth.mockResolvedValue({ user: { id: userId } });
    expect((await call({ endpoint: "https://169.254.169.254/x", keys: { p256dh, auth: authKey } })).status).toBe(400);
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect((await call({ endpoint: fcm, keys: { p256dh, auth: authKey } })).status).toBe(503);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("aboneliği oturum sahibine yazar", async () => {
    expect((await call({ endpoint: fcm, keys: { p256dh, auth: authKey }, user_id: "someone-else" })).status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ endpoint: fcm, user_id: userId }), { onConflict: "endpoint" });
  });
});
