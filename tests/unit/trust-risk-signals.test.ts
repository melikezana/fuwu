import { describe, expect, it } from "vitest";
import { scoreTrustSignals, summarizeRisk } from "@/lib/trust/risk-signals";
import { analyzeReview, summarizeReviews } from "@/lib/ai/review-analysis";

describe("risk sinyalleri (kural tabanlı)", () => {
  it("telefonu kayıtlı ustaya ait başvuru yüksek, sadece tekrar eden başvuru orta", () => {
    const signals = scoreTrustSignals({ duplicate_phone_applications: [
      { application_id: "a1", status: "pending", other_applications: 0, existing_providers: 1 },
      { application_id: "a2", status: "pending", other_applications: 2, existing_providers: 0 },
      { application_id: "a3", status: "pending", other_applications: 0, existing_providers: 0 },
    ] });
    expect(signals.map(s => [s.subject.id, s.severity])).toEqual([["a1", "high"], ["a2", "medium"]]);
  });
  it("iptal, anında bitiş, ek ücret, siparişsiz yorum sinyalleri doğru seviyede ve sıralı", () => {
    const signals = scoreTrustSignals({
      cancel_heavy_customers: [{ customer_id: "c1", cancelled: 4, total: 5 }, { customer_id: "c2", cancelled: 2, total: 8 }],
      cancel_heavy_providers: [{ provider_id: "p1", cancelled: 3, total: 10 }],
      instant_completions: [{ order_id: "o1", provider_id: "p1", seconds: 90 }, { order_id: "o2", provider_id: "p2", seconds: 500 }],
      extra_heavy_orders: [{ order_id: "o3", provider_id: "p1", total_minor: 100000, extras_minor: 250000 }],
      reviews_without_order: [{ review_id: "r1", provider_id: "p1", rating: 5 }],
      fresh_account_reviews: [{ review_id: "r2", provider_id: "p1", rating: 5, account_age_seconds: 120 }],
      thin_applications: [{ application_id: "a9", no_photo: true, no_intro: true, experience_years: 0, created_at: "2026-12-23" }, { application_id: "a8", no_photo: true, no_intro: false, experience_years: 3, created_at: "2026-12-23" }],
    });
    const bySubject = Object.fromEntries(signals.map(s => [s.subject.id, s.severity]));
    expect(bySubject).toMatchObject({ c1: "high", c2: "medium", p1: "high", o1: "high", o2: "medium", o3: "high", r1: "high", r2: "high", a9: "low" });
    expect(bySubject.a8).toBeUndefined();
    expect(signals[0].severity).toBe("high");
    expect(signals.at(-1)!.severity).toBe("low");
    expect(signals.find(s => s.subject.id === "o3")!.reason).toContain("2.500 TL");
    const summary = summarizeRisk(signals);
    expect(summary.high + summary.medium + summary.low).toBe(signals.length);
  });
  it("boş veri → sinyal yok, çökmez", () => {
    expect(scoreTrustSignals({})).toEqual([]);
    expect(scoreTrustSignals({ shared_addresses: undefined, instant_completions: null as never })).toEqual([]);
  });
});

describe("yorum analizi", () => {
  it("olumlu yorum takdir adayı; tema çıkarır", () => {
    const a = analyzeReview({ rating: 5, comment: "Çok ilgili ve dakik, işini biliyor, her yeri temiz bıraktı. Tavsiye ederim." });
    expect(a.sentiment).toBe("positive");
    expect(a.praise).toBe(true);
    expect(a.themes).toEqual(expect.arrayContaining(["punctuality", "cleanliness", "quality"]));
    expect(a.needsHumanReview).toBe(false);
  });
  it("iletişim bilgisi ve platform dışı anlaşma işaretlenir", () => {
    const a = analyzeReview({ rating: 5, comment: "Süper usta, direkt arayın 0555 123 45 67 aramızda halledelim" });
    expect(a.flags).toEqual(expect.arrayContaining(["contact_sharing", "off_platform"]));
    expect(a.praise).toBe(false);
    expect(a.needsHumanReview).toBe(true);
  });
  it("puan ile metin çelişince işaretlenir; hakaret ve tehdit yakalanır", () => {
    expect(analyzeReview({ rating: 5, comment: "Geç geldi, kaba, işi yarım bıraktı, pahalı" }).flags).toContain("rating_text_mismatch");
    expect(analyzeReview({ rating: 1, comment: "serefsiz herif dava açacağım" }).flags).toEqual(expect.arrayContaining(["profanity", "threat"]));
    expect(analyzeReview({ rating: 1, comment: "Prizden kıvılcım çıktı, tehlikeli bıraktı" }).needsHumanReview).toBe(true);
  });
  it("metinsiz yorum puandan okunur", () => {
    expect(analyzeReview({ rating: 2, comment: null }).sentiment).toBe("negative");
    expect(analyzeReview({ rating: 3, comment: "" }).sentiment).toBe("neutral");
    const s = summarizeReviews([{ rating: 5, comment: "harika, zamanında geldi, temiz" }, { rating: 1, comment: "gelmedi" }]);
    expect(s).toMatchObject({ total: 2, positive: 1, negative: 1 });
  });
});
