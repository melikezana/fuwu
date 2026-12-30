import { describe, expect, it } from "vitest";
import { buildSecretaryAgenda, secretaryGreeting, SECRETARY_MAX_NOTES, type SecretaryOrder, type SecretaryThread } from "@/lib/providers/secretary";

// 30 Aralık 2026 Çarşamba 10:00 İstanbul (UTC+3).
const now = Date.parse("2026-12-30T07:00:00Z");
const order = (id: string, startsAt: string, minutes = 60, patch: Partial<SecretaryOrder> = {}): SecretaryOrder => ({
  id, service_name: "Musluk montajı", district_name: "Sarıyer", starts_at: startsAt,
  ends_at: new Date(Date.parse(startsAt) + minutes * 60_000).toISOString(), status: "CONFIRMED", ...patch,
});
const thread = (id: string, unread: number, patch: Partial<SecretaryThread> = {}): SecretaryThread => ({ order_id: id, service_name: "Musluk montajı", other_name: "Ayşe K.", unread, open: true, ...patch });
const agenda = (input: Partial<Parameters<typeof buildSecretaryAgenda>[0]>) => buildSecretaryAgenda({ now, orders: [], threads: [], unansweredReviews: 0, ...input });

describe("usta sekreteri", () => {
  it("bekleyen iş yoksa not üretmez, uydurma iş göstermez", () => {
    const result = agenda({});
    expect(result.notes).toEqual([]);
    expect(result.hidden).toBe(0);
  });

  it("selamı İstanbul saatine göre seçer", () => {
    expect(secretaryGreeting(Date.parse("2026-12-30T04:30:00Z"))).toBe("Günaydın.");
    expect(secretaryGreeting(Date.parse("2026-12-30T10:00:00Z"))).toBe("İyi günler.");
    expect(secretaryGreeting(Date.parse("2026-12-30T17:00:00Z"))).toBe("İyi akşamlar.");
    expect(secretaryGreeting(Date.parse("2026-12-30T23:30:00Z"))).toBe("İyi geceler.");
  });

  it("öncelik sırası: geciken iş, cevap bekleyen müşteri, yaklaşan iş, bugün, yarın, değerlendirme", () => {
    const result = agenda({
      orders: [
        order("gec", "2026-12-30T04:00:00Z"),
        order("yakin", "2026-12-30T08:00:00Z"),
        order("ogleden-sonra", "2026-12-30T12:00:00Z"),
        order("yarin", "2026-12-31T06:00:00Z"),
      ],
      threads: [thread("yakin", 2)],
      unansweredReviews: 1,
    });
    expect(result.notes.map(note => note.kind)).toEqual(["overdue", "message", "soon", "today"]);
    expect(result.notes).toHaveLength(SECRETARY_MAX_NOTES);
    expect(result.hidden).toBe(2);
    expect(result.notes[0]).toMatchObject({ urgent: true, href: "/orders/gec" });
    expect(result.notes[1]).toMatchObject({ urgent: true, href: "/orders/yakin#order-chat" });
    expect(result.notes[1].text).toContain("Ayşe K.");
    expect(result.notes[2].text).toContain("1 sa kaldı");
    expect(result.notes[2].text).toContain("11:00");
    expect(result.notes[3].text).toContain("Bugün 1 randevun var");
    expect(result.notes[3].text).toContain("15:00");
  });

  it("geciken iş bugünün randevusu olarak ikinci kez yazılmaz", () => {
    const result = agenda({ orders: [order("gec", "2026-12-30T04:00:00Z")] });
    expect(result.notes.map(note => note.kind)).toEqual(["overdue"]);
  });

  it("süren iş bugünün işi sayılır ve 'süren iş' diye yazılır", () => {
    const result = agenda({ orders: [order("suren", "2026-12-30T06:30:00Z", 120, { status: "IN_PROGRESS" })] });
    expect(result.notes.map(note => note.kind)).toEqual(["today"]);
    expect(result.notes[0].text).toContain("Süren iş: 09:30");
  });

  it("gün sınırı İstanbul'a göredir: UTC'de bugün görünen gece yarısı sonrası iş yarındır", () => {
    const result = agenda({ orders: [order("gece", "2026-12-30T21:30:00Z")] });
    expect(result.notes.map(note => note.kind)).toEqual(["tomorrow"]);
    expect(result.notes[0].text).toContain("00:30");
  });

  it("birden çok geciken iş ve bekleyen müşteri toplu yazılır", () => {
    const result = agenda({
      orders: [order("a", "2026-12-30T03:00:00Z"), order("b", "2026-12-30T04:00:00Z")],
      threads: [thread("a", 1), thread("b", 3), thread("c", 0), thread("d", 5, { open: false })],
    });
    expect(result.notes[0]).toMatchObject({ kind: "overdue", href: "/provider-dashboard/orders?view=overdue" });
    expect(result.notes[0].text).toContain("2 işinin");
    expect(result.notes[1]).toMatchObject({ kind: "message", href: "/provider-dashboard/messages" });
    expect(result.notes[1].text).toContain("2 müşterin");
  });

  it("biten, iptal edilen ve ödeme bekleyen siparişler nota girmez", () => {
    const result = agenda({
      orders: [
        order("bitti", "2026-12-30T08:00:00Z", 60, { status: "COMPLETED" }),
        order("iptal", "2026-12-30T08:00:00Z", 60, { status: "CANCELLED" }),
        order("odeme", "2026-12-30T08:00:00Z", 60, { status: "PENDING_PAYMENT" }),
        { ...order("bozuk", "2026-12-30T08:00:00Z"), starts_at: "tarih-degil" },
      ],
    });
    expect(result.notes).toEqual([]);
  });

  it("müşteri adı ve hizmet adı kırpılır; isim yoksa 'Müşterin' yazılır", () => {
    const result = agenda({ threads: [thread("x", 1, { other_name: "   ", service_name: "A".repeat(200) })] });
    expect(result.notes[0].text.startsWith("Müşterin sana yazdı")).toBe(true);
    expect(result.notes[0].text.length).toBeLessThan(120);
  });

  it("değerlendirme sayısı bozuksa not yazılmaz", () => {
    expect(agenda({ unansweredReviews: Number.NaN }).notes).toEqual([]);
    expect(agenda({ unansweredReviews: -3 }).notes).toEqual([]);
    expect(agenda({ unansweredReviews: 2 }).notes[0]).toMatchObject({ kind: "review", urgent: false, href: "/provider-dashboard/reviews" });
  });
});
