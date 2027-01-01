import { describe, expect, it } from "vitest";
import { PROVIDER_ROUTER_TOOLS, routeProviderQuestion, routerToQuestion } from "@/services/ai/provider-router";

// 30 Aralık 2026 Çarşamba 10:00 İstanbul.
const now = Date.parse("2026-12-30T07:00:00Z");
const q = (json: unknown, text = "soru") => routerToQuestion(json, text, now);

describe("usta asistanı: yapay zekâ yalnızca araç seçer", () => {
  it("izinli araçları sunucunun kendi soru türüne çevirir", () => {
    expect(q({ tool: "schedule", day: "today", district: "" })).toEqual({ tool: "schedule", day: "today", district: null });
    expect(q({ tool: "schedule", day: "all", district: "Kadıköy" })).toEqual({ tool: "schedule", day: "all", district: "kadikoy" });
    expect(q({ tool: "earnings_month", day: "all", district: "" })).toEqual({ tool: "earnings_month" });
    expect(q({ tool: "quote", day: "all", district: "" })).toEqual({ tool: "handoff", topic: "quote" });
    expect(q({ tool: "crew", day: "all", district: "" })).toEqual({ tool: "handoff", topic: "crew" });
    expect(q({ tool: "none", day: "all", district: "" })).toEqual({ tool: "unknown" });
  });
  it("tarihi modelden almaz: gün ustanın cümlesinden okunur", () => {
    expect(q({ tool: "time_off", day: "tomorrow", district: "", days: ["2031-05-05"] }, "cuma günü dükkânı açmayacağım")).toEqual({ tool: "time_off", days: ["2027-01-01"], partial: false });
    expect(q({ tool: "time_off", day: "all", district: "" }, "birkaç gün dinleneceğim")).toEqual({ tool: "time_off", days: [], partial: false });
    expect(q({ tool: "free_hours", day: "today", district: "" }, "yarın vaktim var mı")).toEqual({ tool: "free_hours", day: "2026-12-31" });
  });
  it("beklenmeyen çıktıyı reddeder: bilinmeyen araç, yanlış tür, SQL ve uzun metin", () => {
    for (const bad of [null, "schedule", 42, [], {}, { tool: "delete_orders" }, { tool: "sql", query: "select * from profiles" }, { tool: ["schedule"] }, { tool: "SCHEDULE" }]) expect(q(bad), JSON.stringify(bad)).toEqual({ tool: "unknown" });
    expect(q({ tool: "schedule", day: "next_year", district: 7 })).toEqual({ tool: "schedule", day: "all", district: null });
    const long = q({ tool: "schedule", day: "all", district: "x'; drop table commerce_orders;-- ".repeat(5) });
    expect(long.tool).toBe("schedule");
    expect((long as { district: string }).district).toMatch(/^[a-z]{1,30}$/);
  });
  it("yazma yapan bir araç yoktur", () => {
    expect([...PROVIDER_ROUTER_TOOLS].sort()).toEqual(["cancelled", "crew", "earnings_month", "free_hours", "messages", "none", "overdue", "quote", "schedule", "time_off"]);
    for (const tool of PROVIDER_ROUTER_TOOLS) expect(tool).not.toMatch(/delete|update|insert|pay|cancel_order|assign|send/);
  });
  it("yapay zekâ yapılandırılmamışsa çağrı yapmaz, 'anlamadım'a düşer", async () => {
    expect(await routeProviderQuestion("dükkânı ne zaman açsam iyi olur", now)).toEqual({ tool: "unknown" });
  });
});
