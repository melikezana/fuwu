import type { AssistantAnalysis, AssistantCategory, AssistantUrgency } from "@/lib/ai/assistant-schema";
import { foldText } from "@/lib/ai/home-playbooks";
import { electric } from "./electric";
import { plumbing } from "./plumbing";
import { whiteGoods } from "./white-goods";
import { cleaning, furniture, locksmith, moving, painting, poolGarden, renovation } from "./home-services";
import { sourceById, type RegisteredSource } from "./sources";
import type { CategoryKnowledge, FaultEntry, KnowledgeReview, RiskLevel } from "./types";

export type { CategoryKnowledge, FaultEntry, KnowledgeReview, ReviewStatus, RiskLevel } from "./types";

/** Tüm kategoriler. Sıra: acil durum ağırlıklı alanlar önce (eşit puanda öncelik). */
export const knowledgeBase: CategoryKnowledge[] = [plumbing, electric, whiteGoods, locksmith, cleaning, painting, furniture, moving, poolGarden, renovation];

export const KNOWLEDGE_VERSION = "2026-12-28";

export function knowledgeStats() {
  const faults = knowledgeBase.reduce((n, c) => n + c.faults.length, 0);
  return { categories: knowledgeBase.length, faults, concepts: knowledgeBase.reduce((n, c) => n + c.concepts.length, 0), sources: knowledgeBase.reduce((n, c) => n + c.sources.length, 0), version: KNOWLEDGE_VERSION };
}

export type RetrievedFault = { category: CategoryKnowledge["category"]; fault: FaultEntry; score: number };

/** Kayıt için geçerli inceleme: kaydın kendi `review` alanı yoksa kategorinin incelemesi. */
export const effectiveReview = (category: CategoryKnowledge, fault: FaultEntry): KnowledgeReview => fault.review ?? category.review;

/**
 * Kaydın kaynak zinciri: kayıt düzeyi `sourceIds` (kütük) + kategori düzeyi `sources` (başlık/URL/erişim tarihi).
 * Raporlar ve admin görünümü için; kullanıcıya kaynak adı gösterilmez (bkz. ADR-001).
 */
export function faultProvenance(category: CategoryKnowledge, fault: FaultEntry) {
  const registry = (fault.sourceIds ?? []).map(id => sourceById.get(id)).filter((s): s is RegisteredSource => Boolean(s));
  return { review: effectiveReview(category, fault), registry, categorySources: category.sources, hasSource: registry.length + category.sources.length > 0 };
}

/** Production'da yalnızca "verified" kayıtlar geri getirilir; taslaklar geliştirme ve eval ortamında görünür. */
export const isPublishable = (category: CategoryKnowledge, fault: FaultEntry, env = process.env.NODE_ENV) =>
  env !== "production" || effectiveReview(category, fault).status === "verified";

/**
 * Hafif geri getirme (retrieval): mesaj sadeleştirilir, her arıza kaydının desenleri ve belirti sözcükleri puanlanır.
 * Kategori ipucu (anahtar kelime tespiti ya da kullanıcının seçtiği hizmet) aynı kategorideki kayıtları öne alır.
 * pgvector/embedding kullanılmaz: 10 kategori × ~60 kayıt için deterministik, ücretsiz ve test edilebilir yöntem yeterlidir
 * (bkz. docs/ai/AI_ARCHITECTURE.md). Kayıt sayısı birkaç yüzü aşarsa embedding katmanı eklenir.
 */
/** Konuşma dili eklerini yazı diline çevirir: "atıyo" → "atıyor", "çalışmıyo" → "çalışmıyor" (desenler yazı diliyle yazılır). */
export const normalizeSpoken = (folded: string) => folded.replace(/([a-z])(iyo|uyo)\b/g, "$1$2r");

export function retrieveKnowledge(text: string, categoryHint: AssistantCategory | null = null, limit = 3): RetrievedFault[] {
  const folded = normalizeSpoken(foldText(text));
  if (!folded.trim()) return [];
  const results: RetrievedFault[] = [];
  for (const category of knowledgeBase) {
    for (const fault of category.faults) {
      if (!isPublishable(category, fault)) continue;
      let score = 0;
      for (const pattern of fault.patterns) if (pattern.test(folded)) score += 3;
      for (const symptom of fault.symptoms) {
        const words = foldText(symptom).split(/[^a-z0-9]+/).filter(w => w.length >= 4);
        const hits = words.filter(w => folded.includes(w)).length;
        if (words.length >= 2 && hits >= 2) score += 1;
      }
      if (score === 0) continue;
      if (categoryHint && categoryHint !== "unknown" && categoryHint === category.category) score += 2;
      if (fault.emergency) score += 1; // güvenlik: acil kayıt eşit puanda öne çıkar
      results.push({ category: category.category, fault, score });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Kategoriye özgü acil tetikleyici var mı (fallback-analysis'teki genel acil listesine ektir). */
export function knowledgeEmergency(text: string): boolean {
  const folded = normalizeSpoken(foldText(text));
  return knowledgeBase.some(c => c.emergencyTriggers.some(p => p.test(folded)));
}

/** Modele kullanıcı turunda verilen dayanak: yalnızca ilgili kayıtlar (istem önbelleği bozulmasın diye sistem talimatına değil). */
export function knowledgePrompt(retrieved: RetrievedFault[], categoryHint: AssistantCategory | null = null) {
  if (!retrieved.length && !categoryHint) return "";
  const lines: string[] = [];
  const cat = knowledgeBase.find(c => c.category === (categoryHint ?? retrieved[0]?.category));
  if (cat) lines.push(`Kategori kavramları (${cat.label}): ${cat.concepts.slice(0, 4).join(" ")}`);
  for (const { fault } of retrieved) {
    lines.push(
      `• ${fault.title} [risk ${fault.risk}${fault.emergency ? ", ACİL" : ""}]` +
        ` Olası nedenler: ${fault.causes.slice(0, 4).join("; ")}.` +
        (fault.differentials?.length ? ` Ayrım: ${fault.differentials.slice(0, 2).join(" ")}` : "") +
        ` Sorulacak: ${fault.questions.slice(0, 2).join(" ")}` +
        ` Güvenli kontrol: ${fault.safeChecks.slice(0, 3).join(" ")}` +
        ` Yalnızca usta: ${fault.proOnly.slice(0, 2).join("; ")}.` +
        (fault.safeRouting ? ` Güvenli yönlendirme: ${fault.safeRouting}` : "") +
        ` Fiyatı etkileyen: ${fault.priceFactors.slice(0, 3).join("; ")}.` +
        (fault.sourceIds?.length ? ` Kaynak: ${fault.sourceIds.join(", ")}.` : ""),
    );
  }
  return `\n\n<bilgi_tabani surum="${KNOWLEDGE_VERSION}">\nDoğrulanmış FUWU bilgi tabanından, bu mesajla ilgili kayıtlar. Dayanak olarak kullan; birebir kopyalama; kesin teşhis sayma.\n${lines.join("\n")}\n</bilgi_tabani>`;
}

/** Aciliyet → risk seviyesi (deterministik; model çıktısına güvenilmez). Acil tetikleyici varsa CRITICAL'e yükseltilir. */
export function riskLevelFor(urgency: AssistantUrgency, text = "", retrieved: RetrievedFault[] = []): RiskLevel {
  if (urgency === "emergency" || knowledgeEmergency(text) || retrieved.some(r => r.fault.emergency && r.score >= 3)) return "CRITICAL";
  if (urgency === "high") return "HIGH";
  if (urgency === "medium") return "MODERATE";
  const top = retrieved[0]?.fault.risk;
  return top === "HIGH" ? "HIGH" : "LOW";
}

/** Kritik risk: satın alma akışından önce gösterilecek uyarı. Model metni yoksa bilgi tabanının güvenli kontrolleri kullanılır. */
export function emergencyWarningFor(analysis: Pick<AssistantAnalysis, "urgency" | "emergencyMessage">, retrieved: RetrievedFault[]): string | null {
  if (analysis.urgency !== "emergency") return null;
  if (analysis.emergencyMessage) return analysis.emergencyMessage;
  const fault = retrieved.find(r => r.fault.emergency)?.fault;
  if (fault?.safeRouting) return fault.safeRouting;
  return fault ? fault.safeChecks.slice(0, 2).join(" ") : "Güvenliğin önce: tehlike varsa bölgeden uzaklaş ve 112'yi ara. Usta randevusu bundan sonra.";
}
