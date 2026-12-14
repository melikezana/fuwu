import { describe, expect, it } from "vitest";
import { customerReminderPush, providerReminderPush, rescuePush } from "@/services/notifications/push";

// Randevudan 1 saat önce: müşteri canlı takibi, usta yola çıkış Face ID'sini hatırlar.
describe("randevu hatırlatması", () => {
  const row = { order_id: "o1", service_name: "Musluk Tamiri", starts_at: "2026-12-15T09:30:00Z", district_name: "Kadıköy" };

  it("müşteriye İstanbul saatiyle, sipariş ekranını açan bildirim gider", () => {
    const message = customerReminderPush(row);
    expect(message).toMatchObject({ title: "Randevuna 1 saat kaldı", data: { orderId: "o1", path: "/siparis/o1" } });
    expect(message.body).toContain("12:30");
    expect(message.body).toMatch(/canlı konum/);
  });

  it("ustaya Face ID hatırlatması gider; müşterinin adı ya da adresi yazmaz", () => {
    const message = providerReminderPush(row);
    expect(message).toMatchObject({ title: "1 saat sonra işin var", data: { orderId: "o1", path: "/usta-is/o1" } });
    expect(message.body).toContain("12:30 · Kadıköy");
    expect(message.body).toMatch(/Face ID/);
  });

  it("usta iptal edince müşteriye Rescue bildirimi gider: ücret alınmadı, başka usta bul", () => {
    const message = rescuePush("Musluk Tamiri", "o1");
    expect(message).toMatchObject({ title: "Ustan randevuyu iptal etti", data: { orderId: "o1", path: "/siparis/o1" } });
    expect(message.body).toMatch(/ücret alınmadı/);
  });
});
