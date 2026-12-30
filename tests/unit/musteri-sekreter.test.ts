import { describe, expect, it } from "vitest";
import { buildCustomerAgenda, type CustomerOrder, type CustomerSecretaryInput } from "@/lib/fuwi/customer-secretary";
import { SECRETARY_MAX_NOTES } from "@/lib/providers/secretary";

// 30 Aralık 2026 Çarşamba 10:00 İstanbul.
const now = Date.parse("2026-12-30T07:00:00Z");
const order = (id: string, startsAt: string, patch: Partial<CustomerOrder> = {}): CustomerOrder => ({
  id, service_name: "Musluk montajı", provider_name: "Ahmet Usta", starts_at: startsAt,
  ends_at: new Date(Date.parse(startsAt) + 3_600_000).toISOString(), status: "CONFIRMED", expires_at: "2026-12-30T07:10:00Z", ...patch,
});
const agenda = (input: Partial<CustomerSecretaryInput>) => buildCustomerAgenda({ now, orders: [], extras: [], threads: [], reviews: [], ...input });

describe("müşteri sekreteri", () => {
  it("bekleyen bir şey yoksa not üretmez", () => {
    expect(agenda({}).notes).toEqual([]);
    expect(agenda({ orders: [order("gecmis", "2026-12-29T08:00:00Z", { status: "COMPLETED" }), order("iptal", "2026-12-30T10:00:00Z", { status: "CANCELLED" })] }).notes).toEqual([]);
  });

  it("öncelik: ek iş onayı, iş bitti onayı, usta yolda, mesaj; sonrası gizlenir", () => {
    const result = agenda({
      orders: [
        order("suren", "2026-12-30T06:00:00Z", { status: "IN_PROGRESS" }),
        order("bitti", "2026-12-30T05:00:00Z", { status: "IN_PROGRESS", service_completed_at: "2026-12-30T06:50:00Z" }),
        order("yolda", "2026-12-30T07:30:00Z", { status: "PROVIDER_ON_THE_WAY" }),
        order("yarin", "2026-12-31T08:00:00Z"),
      ],
      extras: [{ order_id: "suren", extra_minor: 25000 }],
      threads: [{ order_id: "yolda", service_name: "Musluk montajı", other_name: "Ahmet Usta", unread: 1, open: true }],
      reviews: [{ id: "eski", service_name: "Boya", provider_name: "Veli Usta" }],
    });
    expect(result.notes.map(note => note.kind)).toEqual(["extra", "confirm", "on_the_way", "message"]);
    expect(result.notes).toHaveLength(SECRETARY_MAX_NOTES);
    expect(result.hidden).toBe(2);
    expect(result.notes[0].text).toContain("250");
    expect(result.notes[0].text).toContain("Sen onaylamadan ücret eklenmez");
    expect(result.notes[2].href).toBe("/order-tracking/yolda");
  });

  it("ek iş tutarı bozuksa tutar yazmaz; süren olmayan siparişin önerisini saymaz", () => {
    const orders = [order("suren", "2026-12-30T06:00:00Z", { status: "IN_PROGRESS" }), order("bekleyen", "2026-12-31T06:00:00Z")];
    const bad = agenda({ orders, extras: [{ order_id: "suren", extra_minor: Number.NaN }] });
    expect(bad.notes[0].text).toBe("Ahmet Usta ek iş önerdi. Sen onaylamadan ücret eklenmez.");
    expect(agenda({ orders, extras: [{ order_id: "bekleyen", extra_minor: 100 }, { order_id: "baskasinin", extra_minor: 100 }] }).notes.map(note => note.kind)).toEqual(["tomorrow"]);
  });

  it("müşteri onayladıysa 'iş bitti' notu yazılmaz", () => {
    const done = order("bitti", "2026-12-30T05:00:00Z", { status: "IN_PROGRESS", service_completed_at: "2026-12-30T06:50:00Z", customer_confirmed_at: "2026-12-30T06:55:00Z" });
    expect(agenda({ orders: [done] }).notes).toEqual([]);
  });

  it("bugünkü randevu: iki saatten yakınsa kalan süreyi, değilse saati yazar; İstanbul gününe göre", () => {
    const soon = agenda({ orders: [order("yakin", "2026-12-30T08:30:00Z")] });
    expect(soon.notes[0]).toMatchObject({ kind: "today", urgent: true });
    expect(soon.notes[0].text).toContain("Randevuna 1 sa 30 dk kaldı");
    const later = agenda({ orders: [order("aksam", "2026-12-30T14:00:00Z")] });
    expect(later.notes[0]).toMatchObject({ kind: "today", urgent: false });
    expect(later.notes[0].text).toContain("Bugün 17:00'te randevun var");
    expect(agenda({ orders: [order("gece", "2026-12-30T21:30:00Z")] }).notes.map(note => note.kind)).toEqual(["tomorrow"]);
  });

  it("ödeme bekleyen randevu yalnızca süresi dolmadıysa yazılır", () => {
    expect(agenda({ orders: [order("tut", "2026-12-31T08:00:00Z", { status: "PENDING_PAYMENT" })] }).notes.map(note => note.kind)).toEqual(["payment"]);
    expect(agenda({ orders: [order("doldu", "2026-12-31T08:00:00Z", { status: "PENDING_PAYMENT", expires_at: "2026-12-30T06:00:00Z" })] }).notes).toEqual([]);
  });

  it("kapalı yazışma ve okunmuş mesaj not üretmez; birden çok mesaj toplu yazılır", () => {
    const thread = (id: string, unread: number, open = true) => ({ order_id: id, service_name: "Boya", other_name: "Veli Usta", unread, open });
    expect(agenda({ threads: [thread("a", 0), thread("b", 3, false)] }).notes).toEqual([]);
    expect(agenda({ threads: [thread("a", 1), thread("b", 2)] }).notes[0]).toMatchObject({ kind: "message", href: "/account?view=messages" });
  });

  it("usta adı boşsa 'Ustan' yazar; uzun adları kırpar", () => {
    const result = agenda({ orders: [order("yolda", "2026-12-30T07:30:00Z", { status: "PROVIDER_ON_THE_WAY", provider_name: "  ", service_name: "A".repeat(300) })] });
    expect(result.notes[0].text.startsWith("Ustan yola çıktı")).toBe(true);
    expect(result.notes[0].text.length).toBeLessThan(90);
  });
});
