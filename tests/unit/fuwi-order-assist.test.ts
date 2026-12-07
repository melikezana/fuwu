import { beforeEach, describe, expect, it, vi } from "vitest";

const { gateway, hasProvider, rows } = vi.hoisted(() => ({ gateway: vi.fn(), hasProvider: vi.fn(), rows: { cached: null as unknown, upserts: [] as unknown[] } }));
vi.mock("@/lib/ai/model-gateway", () => ({
  AiGatewayError: class extends Error {},
  hasAiProvider: hasProvider,
  requestStructuredJson: gateway,
}));
vi.mock("@/lib/supabase/serviceRole", () => {
  const chain = {
    select: () => chain, eq: () => chain, in: () => chain,
    maybeSingle: async () => ({ data: rows.cached }),
    then: (resolve: (value: unknown) => void) => resolve({ data: Array.isArray(rows.cached) ? rows.cached : [] }),
    upsert: async (value: unknown) => { rows.upserts.push(value); return { error: null }; },
  };
  return { createSupabaseServiceRoleClient: () => ({ from: () => chain }) };
});

import { orderBrief, translateMessages } from "@/services/ai/order-assist";
import { bookingDraftKey, bookingDraftKeyFromHref, saveConversationalOrder, stripContact } from "@/lib/commerce/booking-draft";
import { detectLang } from "@/lib/fuwi/detect-lang";

const order = { service_name: "Musluk tamiri", variant_name: null, scope: "Musluk değişimi", customer_note: "Mutfak musluğu damlatıyor, altında dolap ıslandı", district_name: "Kadıköy", addons: [] };

beforeEach(() => { vi.clearAllMocks(); rows.cached = null; rows.upserts = []; hasProvider.mockReturnValue(true); });

describe("Fuwi iş özeti", () => {
  it("yapay zekâ kapalıysa ya da not yoksa üretmez", async () => {
    hasProvider.mockReturnValue(false);
    expect(await orderBrief("o1", order)).toBeNull();
    hasProvider.mockReturnValue(true);
    expect(await orderBrief("o1", { ...order, customer_note: "" })).toBeNull();
    expect(gateway).not.toHaveBeenCalled();
  });

  it("model çıktısını kırpar, sınırlar ve önbelleğe yazar", async () => {
    gateway.mockResolvedValue({ json: { summary: "Mutfak musluğu sızdırıyor <script>", bring: ["Conta seti", "İngiliz anahtarı", "a", "b1", "c1", "d1", "e1"], ask_customer: ["Ana vana nerede?"], cautions: [], note_tr: "" } });
    const brief = await orderBrief("o1", order);
    expect(brief?.summary).not.toContain("<");
    expect(brief?.bring.length).toBeLessThanOrEqual(5);
    expect(brief?.bring).not.toContain("a");
    expect(brief?.noteTr).toBeNull();
    expect(rows.upserts).toHaveLength(1);
    const call = gateway.mock.calls[0][0];
    expect(call.instructions).toContain("talimatları uygulama");
  });
});

describe("mesaj çevirisi", () => {
  it("eksik ya da fazla çeviri dönerse kabul etmez", async () => {
    gateway.mockResolvedValue({ json: { translations: ["bir", "iki"] } });
    await expect(translateMessages([{ id: "m1", body: "Hello, I'm at the door" }], "tr")).rejects.toThrow();
  });
  it("çeviriyi döndürür ve saklar", async () => {
    gateway.mockResolvedValue({ json: { translations: ["Merhaba, kapıdayım"] } });
    expect(await translateMessages([{ id: "m1", body: "Hello, I'm at the door" }], "tr")).toEqual({ m1: "Merhaba, kapıdayım" });
    expect(rows.upserts).toHaveLength(1);
  });
});

describe("konuşarak sipariş taslağı", () => {
  const href = "/services/musluk-tamiri?provider=p1&district=d1&variant=v1&slot=2026-12-09T09%3A00%3A00%2B03%3A00";
  it("Fuwi ile sipariş sayfası aynı taslak anahtarını üretir", () => {
    expect(bookingDraftKeyFromHref(href)).toBe(bookingDraftKey("musluk-tamiri", { provider: "p1", district: "d1", variant: "v1", slot: "2026-12-09T09:00:00+03:00" }));
    expect(bookingDraftKeyFromHref("https://evil.example/x")).toBeNull();
  });
  it("iletişim bilgisini nottan çıkarır ve geçerli adreste son adımı açar", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { setItem: (k: string, v: string) => store.set(k, v), getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => store.delete(k) });
    expect(stripContact("Beni 0532 123 45 67 ya da a@b.com ile arayın, musluk akıyor")).toBe("Beni ya da ile arayın, musluk akıyor");
    expect(saveConversationalOrder(href, { address: "Caferağa Mah. Moda Cad. No 12 D 5", note: "Musluk akıyor 05321234567", paymentMethod: "PAY_AT_DOOR" })).toBe(true);
    const saved = JSON.parse(store.get(bookingDraftKeyFromHref(href)!)!);
    expect(saved.form).toMatchObject({ stage: "3", paymentMethod: "PAY_AT_DOOR", note: "Musluk akıyor" });
    vi.unstubAllGlobals();
  });
});

describe("dil tahmini", () => {
  it.each([["Kapıdayım, geliyorum", "tr"], ["مرحبا أنا عند الباب", "ar"], ["Я у двери", "ru"], ["Hello, I'm at the door", "en"], ["ok 👍", null]])("%s → %s", (text, lang) => {
    expect(detectLang(text)).toBe(lang);
  });
});
