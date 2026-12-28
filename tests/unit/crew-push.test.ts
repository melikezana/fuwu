import { describe, expect, it } from "vitest";
import { crewAssignedPush, crewJobPush, crewUnassignedPush, webPathFor } from "@/services/notifications/push";
import { cleanName, inviteHash } from "@/services/trust/team";

// Ekip ataması bildirimleri: müşteri gelecek kişiyi önceden bilir; ekip üyesi ücret görmez; metinler Türkçe ve kısa.
describe("ekip atama bildirimleri", () => {
  it("müşteriye gelecek kişinin adı ve Face ID bilgisi gider", () => {
    const message = crewAssignedPush("Kombi Bakımı", "Ali Yılmaz", "Mehmet Usta", "o1");
    expect(message.title).toBe("Bu işe kim gelecek?");
    expect(message.body).toContain("Ali Yılmaz");
    expect(message.body).toContain("Mehmet Usta ekibinden");
    expect(message.body).toMatch(/Face ID/);
    expect(message.data).toEqual({ orderId: "o1", path: "/siparis/o1" });
    expect(webPathFor(message)).toBe("/orders/o1");
  });

  it("atama kaldırılınca müşteri ustanın kendisinin geleceğini öğrenir", () => {
    const message = crewUnassignedPush("Kombi Bakımı", "Mehmet Usta", "o1");
    expect(message.body).toContain("Mehmet Usta kendisi gelecek");
  });

  it("ekip üyesine saat ve iş gider; tutar, adres ve müşteri adı yoktur", () => {
    const message = crewJobPush("Kombi Bakımı", "2026-12-26T06:30:00Z", "o1");
    expect(message.title).toBe("Sana iş atandı");
    expect(message.body).toContain("09:30");
    expect(message.body).not.toMatch(/TL|₺|\d{3,}/);
    expect(message.data).toEqual({ orderId: "o1", path: "/usta-is/o1", webPath: "/orders/o1" });
  });

  it("saat yoksa bildirim yine anlamlı", () => {
    expect(crewJobPush("Kombi Bakımı", null, "o1").body).toMatch(/^Kombi Bakımı\. /);
  });
});

describe("ekip yardımcıları", () => {
  it("ad temizlenir: kontrol karakterleri ve etiketler düşer, 2–60 karakter", () => {
    expect(cleanName("  Ahmet   Yılmaz ")).toBe("Ahmet Yılmaz");
    expect(cleanName("<b>Ali</b>")).toBe("bAli/b");
    expect(cleanName("A")).toBeNull();
    expect(cleanName("x".repeat(61))).toBeNull();
    expect(cleanName(42)).toBeNull();
  });

  it("davet özeti SHA-256 hex; ham bağlantı saklanmaz", () => {
    expect(inviteHash("abc")).toMatch(/^[0-9a-f]{64}$/);
    expect(inviteHash("abc")).not.toBe(inviteHash("abd"));
  });
});
