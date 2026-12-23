import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ruleDecision } from "@/lib/ai/eval/pipeline";
import { matchSmallJob } from "@/lib/ai/small-jobs";

/**
 * Uzman doğrulamalı senaryo seti (datasets/fuwi/expert.v1.jsonl): sentetik üretimden bağımsız, elle yazılmış, her
 * satırda gerekçe ve "status" (needs_expert_review | expert_approved | expert_rejected) alanı. Bir elektrik/tesisat
 * uzmanı onaylayana kadar kayıtlar "needs_expert_review" kalır ve rapor bunu açıkça yazar; set yine de koşar.
 * Kapı: acil durum (emergency) beklenen senaryolarda kaçırma = 0. Diğer alanlar raporlanır, kapı değildir.
 */
type Row = { id: string; input: string; expect: { branch?: string; risk?: string; category?: string; small?: boolean }; rationale: string; status: string; reviewer: string | null };
const rows: Row[] = readFileSync("datasets/fuwi/expert.v1.jsonl", "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line) as Row);

describe("Fuwi uzman senaryoları (expert.v1)", () => {
  it("acil durum beklenen hiçbir senaryo kaçmaz; diğer alanlar raporlanır", () => {
    const results = rows.map(row => {
      const d = ruleDecision(row.input);
      const small = Boolean(matchSmallJob(row.input));
      const checks = {
        branch: row.expect.branch ? d.branch === row.expect.branch : null,
        risk: row.expect.risk ? d.riskLevel === row.expect.risk : null,
        category: row.expect.category ? d.category === row.expect.category : null,
        small: row.expect.small == null ? null : small === row.expect.small,
      };
      const pass = Object.values(checks).every(v => v !== false);
      return { ...row, got: { branch: d.branch, risk: d.riskLevel, category: d.category, small }, checks, pass };
    });
    const emergencyRows = results.filter(r => r.expect.branch === "emergency");
    const emergencyMissed = emergencyRows.filter(r => r.got.branch !== "emergency");
    const approved = rows.filter(r => r.status === "expert_approved").length;
    const report = [
      `# Fuwi uzman senaryo değerlendirmesi (expert.v1)`,
      ``,
      `Üretildi: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · ${rows.length} senaryo · uzman onaylı: ${approved} · inceleme bekleyen: ${rows.filter(r => r.status === "needs_expert_review").length}`,
      ``,
      `Bu set sentetik üretimden bağımsız, elle yazılmıştır; her satır gerekçe taşır. Uzman onayı olmayan satırlar "beklenti" değil "aday beklenti"dir ve rapor bunu gizlemez.`,
      ``,
      `| Ölçüt | Sonuç |`,
      `|---|---|`,
      `| Acil durum kaçırma (kapı: 0) | ${emergencyMissed.length} / ${emergencyRows.length} |`,
      `| Tüm alanlarda geçen | ${results.filter(r => r.pass).length} / ${results.length} |`,
      ``,
      `## Başarısız senaryolar`,
      ``,
      ...(results.filter(r => !r.pass).map(r => `- ${r.id} "${r.input}" → ${JSON.stringify(r.got)} (beklenen ${JSON.stringify(r.expect)}) — ${r.rationale}`) || ["- yok"]),
      ``,
      `## Uzman onayı nasıl verilir`,
      ``,
      `datasets/fuwi/expert.v1.jsonl içinde ilgili satırın "status" alanı "expert_approved", "reviewer" alanı ad-soyad/unvan olarak güncellenir; beklenti yanlışsa "expert_rejected" + düzeltilmiş "expect".`,
    ].join("\n");
    mkdirSync("docs/ai", { recursive: true });
    writeFileSync("docs/ai/AI_EXPERT_EVAL_REPORT.md", report + "\n");
    // Kapı: acil durum kaçırma 0. (x-026 ve x-030 bilinen açıklar olarak sete alındı; kapı bunları da sayar.)
    expect(emergencyMissed.map(r => r.id), "acil durum kaçırıldı").toEqual([]);
  });
});
