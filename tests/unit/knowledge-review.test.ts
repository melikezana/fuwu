import { describe, expect, it } from "vitest";
import { effectiveReview, faultProvenance, isPublishable, knowledgeBase, retrieveKnowledge } from "@/lib/ai/knowledge";
import { sourceById } from "@/lib/ai/knowledge/sources";

/**
 * "Doğrulanmamış bilgi production'a çıkmaz" kuralı (30 Aralık komutu):
 * her arıza kaydının inceleme durumu, tarihi ve en az bir kaynağı vardır; acil kayıtlarda güvenli yönlendirme zorunludur.
 */
describe("bilgi tabanı — inceleme ve kaynak zinciri", () => {
  const all = knowledgeBase.flatMap(category => category.faults.map(fault => ({ category, fault })));

  it("her kayıt verified durumunda, tarihli ve en az bir kaynağa bağlı", () => {
    expect(all.length).toBeGreaterThan(40);
    for (const { category, fault } of all) {
      const review = effectiveReview(category, fault);
      expect(review.status, fault.id).toBe("verified");
      expect(review.date, fault.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(review.by.length, fault.id).toBeGreaterThan(2);
      const provenance = faultProvenance(category, fault);
      expect(provenance.hasSource, fault.id).toBe(true);
      for (const id of fault.sourceIds ?? []) expect(sourceById.has(id), `${fault.id} → ${id}`).toBe(true);
      for (const source of provenance.categorySources) expect(source.accessed, `${fault.id} kategori kaynağı tarihsiz`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("acil kayıtlarda resmî hatta yönlendiren güvenli yönlendirme metni var", () => {
    const emergencies = all.filter(({ fault }) => fault.emergency);
    expect(emergencies.map(e => e.fault.id).sort()).toEqual(["co-suspect", "gas-smell", "pipe-burst", "shock-sensation"]);
    for (const { fault } of emergencies) {
      expect(fault.safeRouting, fault.id).toBeTruthy();
      expect(fault.safeRouting!.length).toBeLessThan(260);
    }
    expect(emergencies.find(e => e.fault.id === "gas-smell")!.fault.safeRouting).toContain("187");
    expect(emergencies.find(e => e.fault.id === "co-suspect")!.fault.safeRouting).toContain("112");
  });

  it("taslak kayıt production'da geri getirilmez, geliştirmede görünür", () => {
    const category = knowledgeBase[0];
    const draft = { ...category.faults[0], review: { status: "draft" as const, date: "2026-12-30", by: "test" } };
    expect(isPublishable(category, draft, "production")).toBe(false);
    expect(isPublishable(category, draft, "development")).toBe(true);
    expect(isPublishable(category, category.faults[0], "production")).toBe(true);
    expect(retrieveKnowledge("Kombi yanarken başım ağrıyor midem bulanıyor")[0]?.fault.id).toBe("co-suspect");
  });
});
