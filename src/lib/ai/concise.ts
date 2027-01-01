import type { AssistantAnalysis } from "./assistant-schema";

/**
 * Fuwi kısa konuşur (kurucu kuralı, 30 Aralık): kimse uzun yazı okumaz. Model ya da kural tabanlı yedek ne kadar
 * uzun yazarsa yazsın, kullanıcıya giden cevap burada sınırlanır: tek cümlelik özet, en fazla üç kısa adım,
 * tek soru. Acil durum mesajı kısaltılmaz; güvenlik uyarısı yarıda kesilemez.
 */
export const CONCISE = { summary: 140, issue: 60, steps: 3, step: 80, avoid: 2, questions: 1, question: 80 } as const;

/** Metni cümle sonunda keser; sığan cümle yoksa sözcük sınırında keser ve üç nokta koymaz. */
export function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?…]+[.!?…]+(?=\s|$)/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    const next = `${out}${out ? " " : ""}${sentence.trim()}`;
    if (next.length > max) break;
    out = next;
  }
  if (out) return out;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[,;:\s]+$/, "")}.`;
}

const list = (items: string[] | undefined, count: number, max: number) => (items ?? []).map(item => shorten(item, max)).filter(Boolean).slice(0, count);

export function conciseAnalysis<T extends AssistantAnalysis>(analysis: T): T {
  return {
    ...analysis,
    summary: shorten(analysis.summary ?? "", CONCISE.summary),
    // Başlıkta yalnızca sorunun adı kalır: "Tesisat arızası; belirtiler bilinmiyor" → "Tesisat arızası".
    likelyIssue: shorten((analysis.likelyIssue ?? "").split(/[;:(]/)[0], CONCISE.issue).replace(/\.$/, ""),
    // Usta gerekiyorsa adım listesi gösterilmez: kullanıcı okuyup uğraşmasın, ustayı seçsin.
    safeFirstSteps: analysis.professionalNeeded && analysis.urgency !== "emergency" ? [] : list(analysis.safeFirstSteps, CONCISE.steps, CONCISE.step),
    avoidDoing: list(analysis.avoidDoing, CONCISE.avoid, CONCISE.step),
    followUpQuestions: list(analysis.followUpQuestions, CONCISE.questions, CONCISE.question),
  };
}
