import { describe, expect, it } from "vitest";
import { arrivalPush, arrivalStage } from "@/services/notifications/push";

// Trendyol Go / Martı gibi: usta yaklaşınca ve kapıya gelince müşteriye haber.
describe("varış bildirimleri", () => {
  it("konuma göre aşamayı bulur", () => {
    expect(arrivalStage({ distance_m: 2400, near: false })).toEqual({ stage: "near", minutes: 7 });
    expect(arrivalStage({ distance_m: 300, near: false })).toEqual({ stage: "near", minutes: 2 });
    expect(arrivalStage({ distance_m: 150, near: true })).toEqual({ stage: "door", minutes: null });
    expect(arrivalStage({ distance_m: null, provider_at_site: true })).toEqual({ stage: "door", minutes: null });
    expect(arrivalStage({ site_distance_m: 1750, distance_m: null })).toEqual({ stage: "near", minutes: 5 });
    expect(arrivalStage({ distance_m: 9000 })).toBeNull();
    expect(arrivalStage({ distance_m: null })).toBeNull();
    expect(arrivalStage(null)).toBeNull();
  });

  it("müşteriye kısa, net ve sipariş ekranını açan bildirim gider", () => {
    const near = arrivalPush({ stage: "near", minutes: 7 }, "Musluk Tamiri", "o1");
    expect(near).toMatchObject({ title: "Ustan yaklaştı", data: { orderId: "o1", path: "/siparis/o1" } });
    expect(near.body).toMatch(/7 dakika/);
    expect(arrivalPush({ stage: "door", minutes: null }, "Musluk Tamiri", "o1").title).toBe("Ustan kapında");
  });
});
