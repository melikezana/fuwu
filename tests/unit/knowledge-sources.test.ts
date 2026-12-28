import { describe, expect, it } from "vitest";
import { knowledgeBase } from "@/lib/ai/knowledge";
import { authoritativeSources, sourceById, sourceRegistry, sourcesFor } from "@/lib/ai/knowledge/sources";
import { ruleDecision } from "@/lib/ai/eval/pipeline";

// Kaynak kütüğü (MASTER PROMPT Faz 2–3): kayıtlar tutarlı, güvenlik-kritik bilgi yabancı kaynağa tek başına yaslanmaz.
describe("Fuwi kaynak kütüğü", () => {
  it("kimlikler tekil, zorunlu alanlar dolu, doğrulanmış kaynakların erişim tarihi var", () => {
    const ids = sourceRegistry.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of sourceRegistry) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.use.length).toBeGreaterThan(10);
      if (s.review === "verified") expect(s.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("mühendislik eğitimi kaynakları Türkiye alan kararında dayanak değildir", () => {
    for (const s of sourceRegistry.filter(s => s.kind === "engineering")) expect(s.authoritativeForTurkey).toBe(false);
    expect(authoritativeSources().map(s => s.id)).toEqual(expect.arrayContaining(["tr-myk", "tr-myk-sihhi-tesisatci-3", "tr-acil-numaralar"]));
  });

  it("bilgi tabanındaki sourceIds kütükte var; yabancı kaynak kullanan her kayıt bir TR kaynağıyla eşlik eder", () => {
    for (const category of knowledgeBase) for (const fault of category.faults) {
      if (!fault.sourceIds) continue;
      for (const id of fault.sourceIds) expect(sourceById.has(id), `${fault.id} → ${id}`).toBe(true);
      const sources = sourcesFor(fault.sourceIds);
      if (sources.some(s => s.country !== "TR")) expect(sources.some(s => s.country === "TR"), `${fault.id} yalnızca yabancı kaynağa dayanıyor`).toBe(true);
      // Güvenlik-kritik (acil) kayıt: en az bir doğrulanmış TR kaynağı.
      if (fault.emergency) expect(sources.some(s => s.country === "TR" && s.review === "verified"), `${fault.id} acil ama TR doğrulanmış kaynak yok`).toBe(true);
    }
  });
});

describe("Yeni bilgi tabanı kayıtları (28 Aralık)", () => {
  const cases: [string, string, string][] = [
    ["Kapı kasaya sürtüyor kapanmıyor", "renovation", "door-repair"],
    ["PVC pencere kolu tam dönmüyor rüzgar alıyor", "renovation", "window-repair"],
    ["Yağmur yağınca terastan alt kata su geçiyor yalıtım lazım", "renovation", "waterproofing"],
    ["Peteğin altı soğuk üstü sıcak ısınmıyor", "plumbing", "radiator-heating"],
    ["Taşınma sonrası derin temizlik lazım mutfak yağ içinde", "cleaning", "deep-clean"],
  ];
  it.each(cases)("%s → %s / %s", (input, category, kb) => {
    const d = ruleDecision(input);
    expect(d.category).toBe(category);
    expect(d.knowledgeRefs.some(ref => ref.includes(kb)), JSON.stringify(d)).toBe(true);
  });

  it("karbon monoksit belirtileri acil durumdur", () => {
    for (const input of ["Kombi yanarken başım ağrıyor midem bulanıyor", "sobayı yakınca baş dönmesi oluyor evde", "karbon monoksit zehirlenmesi olabilir mi alev sarı yanıyor"]) {
      const d = ruleDecision(input);
      expect(d.branch, input).toBe("emergency");
      expect(d.riskLevel).toBe("CRITICAL");
    }
  });

  it("su + elektrik ve taşıyıcı hasar acildir; duvardaki ince çatlak boya işidir", () => {
    expect(ruleDecision("Tavandan priz üstüne su damlıyor").branch).toBe("emergency");
    expect(ruleDecision("Kolon çatladı ve eğildi").branch).toBe("emergency");
    const paint = ruleDecision("Duvarda ince çatlak var boya yapılacak");
    expect(paint.branch).toBe("analysis");
    expect(paint.category).toBe("painting");
  });
});
