import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseAssistantAnalysis, strictBoolean } from "@/lib/ai/assistant-schema";
import { ruleDecision } from "@/lib/ai/eval/pipeline";

/** AI mühendislik denetimi (23 Aralık 2026) bulgularının gerileme testleri; bkz. docs/ai/AI_ENGINEERING_AUDIT_2026-12-23.md */
const route = readFileSync("src/app/api/ai-assistant/analyze/route.ts", "utf8");
const entry = readFileSync("src/components/fuwi/FuwiEntry.tsx", "utf8");
const uploader = readFileSync("src/components/ai/ImageUploader.tsx", "utf8");

const base = {
  summary: "Lavabo altındaki bağlantıda sızıntı olabilir.", likelyIssue: "Sifon bağlantısı gevşemiş olabilir", category: "plumbing", urgency: "medium", confidence: 0.6,
  safeFirstSteps: ["Ara vanayı kapat."], avoidDoing: [], professionalNeeded: true, emergencyMessage: null, followUpQuestions: [], providerSearchRecommended: true,
};

describe("A-06 gevşek boolean dönüşümü", () => {
  it("'false' metni false, belirsiz değer güvenli varsayılan", () => {
    expect(strictBoolean("false", true)).toBe(false);
    expect(strictBoolean("TRUE", false)).toBe(true);
    expect(strictBoolean(1, false)).toBe(false);
    expect(strictBoolean("evet", false)).toBe(false);
    const parsed = parseAssistantAnalysis({ ...base, professionalNeeded: "false", providerSearchRecommended: "yes" });
    expect(parsed?.professionalNeeded).toBe(false);
    expect(parsed?.providerSearchRecommended).toBe(false);
  });
});

describe("A-05 acil durum her yönlendirmeden önce", () => {
  it("canlı rotada niyet, platform ve kapsam dışı dalları acil durumda atlanır", () => {
    const first = route.indexOf("const emergencyFirst = includesEmergencySignal(parsedRequest);");
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(route.indexOf("detectAssistantIntent(parsedRequest.message)"));
    expect(route).toContain("!emergencyFirst && parsedRequest.message ? detectAssistantIntent(");
    expect(route).toContain("!emergencyFirst && parsedRequest.locale === \"tr\"");
    expect(route).toContain("!emergencyFirst && !parsedRequest.imageDataUrl && parsedRequest.message ? detectOutOfScope(");
  });
  it("kural hattı aynı sırayı uygular", () => {
    expect(ruleDecision("gaz kokusu var ama usta bul bana hemen").branch).toBe("emergency");
    expect(ruleDecision("gaz kokuyor, ödeme nasıl yapılıyor").branch).toBe("emergency");
    expect(ruleDecision("arabamın garajında gaz kokusu var").branch).toBe("emergency");
    expect(ruleDecision("asansörde mahsur kaldım").branch).toBe("emergency");
    expect(ruleDecision("usta bul").branch).toBe("intent");
  });
});

describe("A-04 CRITICAL risk ile urgency tutarlılığı", () => {
  it("risk CRITICAL ise urgency emergency'ye çekilir, usta araması kapanır", () => {
    expect(route).toContain('riskLevel === "CRITICAL" && analysis.urgency !== "emergency"');
    expect(route).toContain('urgency: "emergency", professionalNeeded: true, providerSearchRecommended: false');
    for (const text of ["prizden kıvılcım çıktı", "duvara dokununca elektrik çarpıyor", "kombiden duman çıkıyor"]) {
      const d = ruleDecision(text);
      expect(d.riskLevel, text).toBe("CRITICAL");
      expect(d.urgency, text).toBe("emergency");
    }
  });
});

describe("A-07/A-09 şeffaflık: kural tabanlı yedek ve değerlendirilemeyen fotoğraf", () => {
  it("API degraded yanıtta imageIgnored taşır; arayüz notu gösterir", () => {
    expect(route).toContain("imageIgnored: Boolean(parsedRequest.imageDataUrl)");
    expect(entry).toContain("if (body.degraded) push({ kind: \"text\", text: body.imageIgnored ? `${t.degradedNote} ${t.imageIgnored}` : t.degradedNote });");
    const i18n = readFileSync("src/lib/fuwi/i18n.ts", "utf8");
    expect((i18n.match(/degradedNote: "/g) ?? []).length).toBe(4);
    expect((i18n.match(/imageIgnored: "/g) ?? []).length).toBe(4);
  });
});

describe("A-08 fotoğraf kişisel verisi", () => {
  it("fotoğraf her zaman yeniden kodlanır (EXIF/konum atılır); sunucu görseli saklamaz", () => {
    expect(uploader).toContain("return candidate;");
    expect(uploader).not.toContain("candidate.size <= file.size || file.size > maxImageBytes ? candidate : file");
    expect(route).toContain("imageReference = `assistant-upload:${imageHash.slice(0, 16)}`");
    expect(route).not.toMatch(/storage\.from\([^)]*\)\.upload\([^)]*imageDataUrl/);
  });
});

describe("A-10 gecikme ve hata ölçümü", () => {
  it("başarılı, hatalı, süre aşımı ve yedek yollar ai_usage'a yazılır", () => {
    expect(route).toContain('{ latencyMs: Date.now() - startedAt, outcome: "ok" }');
    expect(route).toContain('outcome: response.status === 408 ? "timeout" : "error"');
    expect(route).toContain('outcome: controller.signal.aborted ? "timeout" : "error"');
    expect(route).toContain('recordAiUsage("openai", "rule-layer", "fuwi", null, { outcome: "fallback"');
    const migration = readFileSync("supabase/migrations/20261223300000_ai_usage_latency.sql", "utf8");
    expect(migration).toContain("latency_ms");
    expect(migration).toContain("outcome in ('ok','error','timeout','fallback')");
  });
});
