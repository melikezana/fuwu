import { describe, expect, it } from "vitest";
import { buildFallbackAnalysis, detectOutOfScope } from "@/lib/ai/fallback-analysis";
import { matchOutOfScopeDomain, outOfScopeSummary } from "@/lib/ai/out-of-scope";

describe("Fuwi kapsam dışı istek", () => {
  it("ev hizmeti olmayan istekleri tanır", () => {
    expect(detectOutOfScope("arabamın lastiği değişecek, gelir misin")).toBe("vehicle");
    expect(detectOutOfScope("bana web sitesi yap")).toBe("software");
    expect(detectOutOfScope("ingilizce ödevimi yapar mısın")).toBe("homework");
    expect(detectOutOfScope("köpeğimi gezdirecek biri lazım")).toBe("pet");
    expect(detectOutOfScope("düğün için fotoğrafçı arıyorum")).toBe("event");
    expect(detectOutOfScope("kuaför lazım")).toBe("beauty");
  });
  it("ev hizmeti sinyali ya da acil durum varsa kapsam dışı saymaz", () => {
    expect(detectOutOfScope("musluk damlatıyor")).toBeNull();
    expect(detectOutOfScope("köpek kapıyı tırmaladı, kapı boyası gerekiyor")).toBeNull();
    expect(detectOutOfScope("gaz kokusu var")).toBeNull();
    expect(detectOutOfScope("")).toBeNull();
    expect(matchOutOfScopeDomain("evet")).toBeNull();
  });
  it("kural tabanlı yedek kapsam cevabı verir, usta aramaz, geçmişe bakmaz", () => {
    const analysis = buildFallbackAnalysis({ message: "arabamın lastiği değişecek", history: ["musluk damlatıyor"], categoryHint: "plumbing" });
    expect(analysis.category).toBe("unknown");
    expect(analysis.professionalNeeded).toBe(false);
    expect(analysis.providerSearchRecommended).toBe(false);
    expect(analysis.safeFirstSteps).toEqual([]);
    expect(analysis.summary).toContain("kapsamında değil");
    expect(analysis.summary).toContain("temizlik");
  });
  it("dört dilde özet üretir", () => {
    for (const locale of ["tr", "en", "ar", "ru"] as const) expect(outOfScopeSummary(locale, "software").length).toBeGreaterThan(40);
  });
});
