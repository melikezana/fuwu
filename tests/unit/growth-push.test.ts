import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { PublicOffer } from "@/lib/commerce/types";

const { auth, rate, serviceRole } = vi.hoisted(() => ({ auth: vi.fn(), rate: vi.fn(), serviceRole: vi.fn() }));
vi.mock("@/services/auth/server", () => ({ getServerAuthContext: auth }));
vi.mock("@/lib/commerce/rate", () => ({ commerceRateLimit: rate }));
vi.mock("@/lib/commerce/api", () => ({ withCommerceApi: (handler: unknown) => handler }));
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: serviceRole }));

import { formatTl, localDescription, localFaq, localJsonLd, localTitle, locative, priceFromMinor, safeJsonLd, servedDistricts } from "@/lib/local-seo";
import { activationMessage, buildActivationQueue, whatsappNumber } from "@/services/admin/activation";
import { chatPush, deliverPush, orderStatusPush, shouldSendChatPush } from "@/services/notifications/push";
import { DELETE, POST } from "@/app/api/account/push-token/route";

const offer = (over: Partial<PublicOffer>): PublicOffer => ({ id: "o", provider_id: "p1", service_id: "s1", variant_id: null, price_minor: 100000, duration_minutes: 60, district_ids: ["d1"], variant_name: null, provider_name: "Murat K.", profile_image_url: null, rating: 4.9, review_count: 12, ...over });
const service = { id: "s1", slug: "ev-temizligi", name: "Ev temizliği", description: "Evin baştan sona temizliği.", scope: "Mutfak, banyo, odalar.", exclusions: "Cam dışı" };
const districts = [{ id: "d1", name: "Kadıköy", slug: "kadikoy" }, { id: "d2", name: "Beşiktaş", slug: "besiktas" }, { id: "d3", name: "Beyoğlu", slug: "beyoglu" }];

describe("yerel arama sayfaları", () => {
  it("Türkçe bulunma ekini doğru çeker", () => {
    expect(["Kadıköy", "Üsküdar", "Beşiktaş", "Fatih", "Beyoğlu", "Zeytinburnu", "Beylikdüzü", "İstanbul", "Esenyurt", "Şişli", "Kartal"].map(locative))
      .toEqual(["Kadıköy'de", "Üsküdar'da", "Beşiktaş'ta", "Fatih'te", "Beyoğlu'nda", "Zeytinburnu'nda", "Beylikdüzü'nde", "İstanbul'da", "Esenyurt'ta", "Şişli'de", "Kartal'da"]);
  });

  it("fiyatı ve ilçeyi yalnızca gerçek tekliflerden alır", () => {
    const offers = [offer({ price_minor: 150000, customer_price_minor: 165000 }), offer({ id: "o2", provider_id: "p2", price_minor: 120000, district_ids: ["d2"] })];
    expect(priceFromMinor(offers)).toBe(120000);
    expect(priceFromMinor([])).toBeNull();
    expect(servedDistricts(offers, "s1", districts).map(d => d.slug)).toEqual(["kadikoy", "besiktas"]);
    expect(localTitle(service, districts[0], 165000)).toBe("Kadıköy Ev temizliği · 1.650 TL'den başlayan sabit fiyat | FUWU");
    expect(localTitle(service, null, null)).toBe("İstanbul Ev temizliği · Sabit fiyat, anında randevu | FUWU");
    expect(localDescription(service, districts[0], [offers[0]])).toContain("Kadıköy'de 1 onaylı usta");
    expect(formatTl(165000)).toBe("1.650");
  });

  it("teklif yokken fiyat uydurmaz", () => {
    const faq = localFaq(service, districts[0], []);
    expect(faq[0].answer).not.toMatch(/\d+ TL/);
    expect(faq.some(item => item.answer === "Cam dışı")).toBe(true);
    const ld = localJsonLd(service, districts[0], []) as { "@graph": Array<Record<string, unknown>> };
    expect(ld["@graph"][0].offers).toBeUndefined();
    expect((localJsonLd(service, districts[0], [offer({})]) as { "@graph": Array<Record<string, unknown>> })["@graph"][0].offers).toMatchObject({ priceCurrency: "TRY", lowPrice: "1000.00" });
  });

  it("JSON-LD içinden script kaçışı yapılamaz", () => {
    const out = safeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

describe("usta aktivasyonu", () => {
  it("hizmeti olmayan onaylı ustaları en uzun bekleyenden sıralar", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    const rows = buildActivationQueue([
      { id: "a", name: "Ali Kaya", phone: "05321234567", created_at: "2026-12-01T12:00:00Z", last_active_at: null },
      { id: "b", name: "Veli", phone: null, created_at: "2026-11-01T12:00:00Z", last_active_at: "2026-12-07T12:00:00Z" },
      { id: "c", name: "Has Offer", phone: null, created_at: "2026-10-01T12:00:00Z", last_active_at: null },
    ], ["c"], now);
    expect(rows.map(r => [r.id, r.approvedDays, r.lastActiveDays])).toEqual([["b", 37, 1], ["a", 7, null]]);
    expect(activationMessage("Ali Kaya")).toMatch(/^Merhaba Ali, .*provider-dashboard\/store$/);
  });

  it("WhatsApp numarasını ülke koduyla yazar", () => {
    expect(["05321234567", "5321234567", "+905321234567", "905321234567"].map(whatsappNumber)).toEqual(Array(4).fill("905321234567"));
  });
});

describe("anlık bildirim", () => {
  it("kilit ekranına kişisel veri koymaz", () => {
    const message = orderStatusPush("PROVIDER_ON_THE_WAY", "Musluk montajı", "o1");
    expect(message).toEqual({ title: "Ustan yola çıktı", body: "Musluk montajı için ustan yolda. Uygulamadan takip edebilirsin.", data: { orderId: "o1", path: "/siparis/o1" } });
    expect(orderStatusPush("PENDING_PAYMENT", "x", "o1")).toBeNull();
    expect(chatPush("Musluk montajı", "o1").body).not.toMatch(/:/);
  });

  it("aynı sipariş için mesaj bildirimini seyreltir", () => {
    expect(shouldSendChatPush("o9", 1_000_000)).toBe(true);
    expect(shouldSendChatPush("o9", 1_060_000)).toBe(false);
    expect(shouldSendChatPush("o9", 1_121_000)).toBe(true);
  });

  it("Expo'ya gönderir, kayıtsız cihazı silinmek üzere döner", async () => {
    const good = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]";
    const gone = "ExponentPushToken[bbbbbbbbbbbbbbbbbbbb]";
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }] }), { status: 200 }));
    const result = await deliverPush([good, gone, "not-a-token", good], orderStatusPush("COMPLETED", "Kapı açma", "o1")!, { fetchImpl, accessToken: "t" });
    expect(result).toEqual({ invalid: [gone], sent: 1 });
    const [, init] = fetchImpl.mock.calls[0];
    expect(JSON.parse(init.body)).toHaveLength(2);
    expect(init.headers.Authorization).toBe("Bearer t");
  });
});

describe("bildirim token'ı uç noktası", () => {
  const userId = "ad000000-0000-4000-8000-000000000001";
  const token = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]";
  const call = (method: "POST" | "DELETE", body: unknown) => (method === "POST" ? POST : DELETE as unknown as typeof POST)(new NextRequest("https://www.fuwu.com.tr/api/account/push-token", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) as never);
  let table: { upsert: ReturnType<typeof vi.fn>; select: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
  let eqDelete: ReturnType<typeof vi.fn>;
  let inDelete: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    rate.mockResolvedValue(null);
    auth.mockResolvedValue({ user: { id: userId } });
    eqDelete = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
    inDelete = vi.fn().mockResolvedValue({});
    table = {
      upsert: vi.fn().mockResolvedValue({ error: null }),
      select: vi.fn().mockReturnValue({ eq: () => ({ order: vi.fn().mockResolvedValue({ data: Array.from({ length: 12 }, (_, i) => ({ token: `t${i}` })) }) }) }),
      delete: vi.fn().mockReturnValue({ eq: eqDelete, in: inDelete }),
    };
    serviceRole.mockReturnValue({ from: () => table });
  });

  it("girişsiz ve geçersiz token'ı reddeder", async () => {
    auth.mockResolvedValue({ user: null });
    expect((await call("POST", { token, platform: "ios" })).status).toBe(401);
    auth.mockResolvedValue({ user: { id: userId } });
    expect((await call("POST", { token: "x", platform: "ios" })).status).toBe(400);
    expect((await call("POST", { token, platform: "web" })).status).toBe(400);
    expect(table.upsert).not.toHaveBeenCalled();
  });

  it("token'ı oturum sahibine yazar, 10 cihazdan fazlasını siler", async () => {
    expect((await call("POST", { token, platform: "android", user_id: "someone-else" })).status).toBe(200);
    expect(table.upsert).toHaveBeenCalledWith(expect.objectContaining({ token, user_id: userId, platform: "android" }), { onConflict: "token" });
    expect(inDelete).toHaveBeenCalledWith("token", ["t10", "t11"]);
  });

  it("yalnızca kendi token'ını siler", async () => {
    expect((await call("DELETE", { token })).status).toBe(200);
    expect(eqDelete).toHaveBeenCalledWith("token", token);
  });
});
