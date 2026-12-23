import { describe, expect, it } from "vitest";
import { isUrgentOrder, urgentLine, urgentResponseMinutes } from "@/lib/commerce/urgent";
import { urgentMetric } from "@/lib/providers/scorecard";
import type { OrderEvent } from "@/lib/commerce/types";

const ev = (status: OrderEvent["status"], iso: string): OrderEvent => ({ id: `${status}-${iso}`, order_id: "o1", status, created_at: iso });
const base = { completed_count: 0, cancelled_count: 0, disputed_count: 0, arrival_checked_count: 0, on_time_count: 0, rating_avg: null, review_count: 0, window_days: 90 };

describe("acil iş sayacı", () => {
  it("randevusu 3 saat içinde olan sipariş acildir", () => {
    expect(isUrgentOrder({ created_at: "2026-12-23T10:00:00Z", starts_at: "2026-12-23T12:00:00Z" })).toBe(true);
    expect(isUrgentOrder({ created_at: "2026-12-23T10:00:00Z", starts_at: "2026-12-24T10:00:00Z" })).toBe(false);
  });
  it("onaydan yola çıkmaya kadar geçen dakika ölçülür; olay yoksa null", () => {
    const events = [ev("CONFIRMED", "2026-12-23T10:00:00Z"), ev("PROVIDER_ON_THE_WAY", "2026-12-23T10:42:00Z")];
    expect(urgentResponseMinutes(events)).toBe(42);
    expect(urgentResponseMinutes([ev("CONFIRMED", "2026-12-23T10:00:00Z")])).toBeNull();
  });
  it("sipariş ekranı satırı: sayıyor → bekleniyor (hedef aşıldı) → yola çıktı", () => {
    const order = { created_at: "2026-12-23T10:00:00Z", starts_at: "2026-12-23T11:00:00Z", status: "CONFIRMED" };
    const confirmed = [ev("CONFIRMED", "2026-12-23T10:00:00Z")];
    expect(urgentLine(order, confirmed, Date.parse("2026-12-23T10:10:00Z"))).toMatchObject({ tone: "wait" });
    expect(urgentLine(order, confirmed, Date.parse("2026-12-23T10:45:00Z"))).toMatchObject({ tone: "late" });
    const gone = [...confirmed, ev("PROVIDER_ON_THE_WAY", "2026-12-23T10:12:00Z")];
    expect(urgentLine({ ...order, status: "PROVIDER_ON_THE_WAY" }, gone, null)).toMatchObject({ tone: "good", text: expect.stringContaining("12 dakika") });
    expect(urgentLine({ ...order, starts_at: "2026-12-25T10:00:00Z" }, confirmed, null)).toBeNull();
  });
  it("karne göstergesi: veri yok / iyi / dikkat / geliştir", () => {
    expect(urgentMetric({ ...base }).tone).toBe("empty");
    expect(urgentMetric({ ...base, urgent_count: 3, urgent_responded: 3, urgent_median_minutes: 18, urgent_late_count: 0 })).toMatchObject({ tone: "good", value: "18 dk" });
    expect(urgentMetric({ ...base, urgent_count: 3, urgent_responded: 3, urgent_median_minutes: 45, urgent_late_count: 2 }).tone).toBe("watch");
    expect(urgentMetric({ ...base, urgent_count: 3, urgent_responded: 2, urgent_median_minutes: 90, urgent_late_count: 2 }).tone).toBe("risk");
    expect(urgentMetric({ ...base, urgent_count: 2, urgent_responded: 0, urgent_median_minutes: null, urgent_late_count: 0 }).tone).toBe("watch");
  });
});
