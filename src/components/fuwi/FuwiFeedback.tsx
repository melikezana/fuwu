"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";

export type FeedbackMeta = { category: string; riskLevel?: string | null; knowledgeRefs?: string[]; degraded?: boolean; conversationId?: string | null; locale: string };

const REASONS: Array<{ id: string; label: string }> = [
  { id: "yanlis_kategori", label: "Yanlış hizmet" },
  { id: "eksik_bilgi", label: "Eksik kaldı" },
  { id: "yanlis_bilgi", label: "Yanlış bilgi" },
  { id: "anlasilmaz", label: "Anlaşılmadı" },
];

/**
 * Fuwi cevabı için tek dokunuş geri bildirim. Mesaj metni gönderilmez; yalnızca cevabın sınıflandırma meta verisi.
 * "Yaramadı" seçilince kısa sebep çipleri açılır. Sonuç admin › Yapay zekâ panelinde toplanır ve düzeltmeler
 * değerlendirme setini besler.
 */
export function FuwiFeedback({ meta, labels }: { meta: FeedbackMeta; labels?: { ask: string; up: string; down: string; thanks: string } }) {
  const t = labels ?? { ask: "Bu cevap işe yaradı mı?", up: "Evet", down: "Hayır", thanks: "Teşekkürler, Fuwi bundan öğreniyor." };
  const [state, setState] = useState<"idle" | "down" | "sent">("idle");
  const send = async (verdict: "up" | "down", reason?: string) => {
    setState("sent");
    try {
      await fetch("/api/ai-assistant/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verdict, reason, category: meta.category, riskLevel: meta.riskLevel ?? null, knowledgeRefs: meta.knowledgeRefs ?? [], degraded: Boolean(meta.degraded), conversationId: meta.conversationId ?? null, locale: meta.locale }) });
    } catch { /* geri bildirim en iyi çabadır; kullanıcıyı rahatsız etmez */ }
  };
  if (state === "sent") return <p className="fuwi-feedback is-done" role="status">{t.thanks}</p>;
  if (state === "down") return (
    <div className="fuwi-feedback" role="group" aria-label={t.ask}>
      {REASONS.map(reason => <button type="button" key={reason.id} onClick={() => void send("down", reason.id)}>{reason.label}</button>)}
    </div>
  );
  return (
    <div className="fuwi-feedback" role="group" aria-label={t.ask}>
      <span>{t.ask}</span>
      <button type="button" onClick={() => void send("up")} aria-label={t.up}><ThumbsUp size={14} aria-hidden /> {t.up}</button>
      <button type="button" onClick={() => setState("down")} aria-label={t.down}><ThumbsDown size={14} aria-hidden /> {t.down}</button>
    </div>
  );
}
