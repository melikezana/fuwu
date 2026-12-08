"use client";
import { useRef, useState } from "react";
import { Mail, Sparkles } from "lucide-react";
import { CopyText } from "@/components/trust/CopyText";
import { SUPPORT_CATEGORY_LABELS, SUPPORT_URGENCY_LABELS, type SupportDraft as Draft } from "@/lib/ai/support-labels";

/**
 * Admin destek kartında Fuwi yanıt taslağı. Taslak düzenlenebilir; e-posta admin'in kendi
 * e-posta uygulamasında açılır, gönderme kararı admin'dedir.
 */
export function SupportDraft({ id, email, subject }: { id: string; email: string; subject: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function generate() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/support/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.draft) throw new Error(data.message || "Taslak hazırlanamadı.");
      setDraft(data.draft as Draft); setReply((data.draft as Draft).reply);
    } catch (e) { setError(e instanceof Error ? e.message : "Taslak hazırlanamadı."); } finally { inFlight.current = false; setBusy(false); }
  }

  if (!draft) return (
    <div className="fusion-actions">
      <button type="button" className="commerce-secondary" disabled={busy} onClick={generate}><Sparkles size={16} aria-hidden /> {busy ? "Fuwi hazırlıyor…" : "Fuwi ile yanıt taslağı"}</button>
      {error && <p className="commerce-error" role="alert">{error}</p>}
    </div>
  );
  const mailto = `mailto:${email}?subject=${encodeURIComponent(`Re: ${subject}`)}&body=${encodeURIComponent(reply)}`;
  return (
    <div className="fuwi-support-draft" aria-live="polite">
      <p className="commerce-eyebrow">Fuwi · {SUPPORT_CATEGORY_LABELS[draft.category]} · {SUPPORT_URGENCY_LABELS[draft.urgency]}{draft.source === "rules" ? " · basit mod" : ""}</p>
      <p><strong>Özet:</strong> {draft.summary}</p>
      {draft.missing.length > 0 && <p className="commerce-help">İstenecek bilgi: {draft.missing.join(", ")}</p>}
      <label className="commerce-field">Yanıt taslağı (göndermeden önce düzenle)
        <textarea rows={7} maxLength={1500} value={reply} onChange={e => setReply(e.target.value)} />
      </label>
      <div className="fusion-actions">
        <a className="commerce-button" href={mailto}><Mail size={16} aria-hidden /> Taslakla e-posta aç</a>
        <CopyText text={reply} label="Taslağı kopyala" />
      </div>
      <p className="commerce-help">Taslak iade, tutar ya da tarih sözü vermez. Gerekirse sen ekle.</p>
    </div>
  );
}
