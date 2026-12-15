import { describe, expect, it } from "vitest";
import { digestPath, digestText } from "@/services/admin/founder-digest";
import { webPathFor } from "@/services/notifications/push";

describe("kurucu sabah özeti", () => {
  it("tek paragraf, yalnızca sayılar; bekleyen başvuru ve açık kayıt öne çıkar", () => {
    const text = digestText({ pendingApplications: 2, newOrders: 3, completedOrders: 1, providerCancellations: 1, openCases: 1, newUsers: 4, publishedProviders: 5 });
    expect(text).toContain("3 yeni sipariş");
    expect(text).toContain("2 usta başvurusu onay bekliyor");
    expect(text).toContain("1 usta iptali");
    expect(text).toContain("1 açık destek kaydı");
    expect(text).not.toMatch(/@|\+90|0\d{3}/);
  });
  it("sessiz günde kısa kalır ve panele götürür", () => {
    const quiet = { pendingApplications: 0, newOrders: 0, completedOrders: 0, providerCancellations: 0, openCases: 0, newUsers: 0, publishedProviders: 0 };
    expect(digestText(quiet)).toContain("Bekleyen usta başvurusu yok");
    expect(digestPath(quiet)).toBe("/admin");
    expect(digestPath({ ...quiet, pendingApplications: 1 })).toBe("/admin/provider-applications");
    expect(digestPath({ ...quiet, openCases: 1 })).toBe("/admin/support");
  });
  it("admin bildirimi yalnızca site içi güvenli yola açılır", () => {
    const base = { title: "t", body: "b" };
    expect(webPathFor({ ...base, data: { orderId: "", path: "/admin", webPath: "/admin/provider-applications/abc" } })).toBe("/admin/provider-applications/abc");
    expect(webPathFor({ ...base, data: { orderId: "o1", path: "/siparis/o1", webPath: "https://evil.example/x" } })).toBe("/orders/o1");
    expect(webPathFor({ ...base, data: { orderId: "o1", path: "/siparis/o1", webPath: "//evil.example" } })).toBe("/orders/o1");
    expect(webPathFor({ ...base, data: { orderId: "o1", path: "/siparis/o1" } })).toBe("/orders/o1");
  });
});
