"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";

type Result = { provider: "anthropic" | "openai"; model: string; ok: boolean; code?: string; httpStatus?: number | null; hint?: string; ms: number };

const hint = (r: Result) => {
  if (r.ok) return "Çalışıyor.";
  if (r.hint) return r.hint;
  if (r.httpStatus === 401 || r.httpStatus === 403) return "Anahtar geçersiz ya da yetkisiz. Anahtarı yeniden oluşturup Vercel'e yapıştır.";
  if (r.httpStatus === 404 || r.httpStatus === 400) return "Model adı bulunamadı ya da desteklenmiyor. Model değişkenini boşalt (varsayılan kullanılır) ya da panelde görünen adı yaz.";
  if (r.httpStatus === 429) return "Kota ya da kredi bitmiş olabilir. Sağlayıcı panelinde faturalandırmayı kontrol et.";
  if (r.code === "ai-network-error") return "Sağlayıcıya ulaşılamadı ya da zaman aşımı. Biraz sonra yeniden dene.";
  return "İstek başarısız. Sağlayıcı panelinde anahtarı ve kotayı kontrol et.";
};

/** Yönetici kurulum sayfası: tanımlı yapay zekâ sağlayıcılarına gerçek bir deneme isteği gönderir. */
export function AiCheckButton() {
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ configured: boolean; results: Result[] } | null>(null);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/ai-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setError(data.message || "Deneme yapılamadı."); return; }
      setState(data);
    } catch { setError("Bağlantı kurulamadı."); } finally { setBusy(false); }
  }
  return (
    <section className="commerce-panel" aria-labelledby="ai-check-title">
      <h2 id="ai-check-title"><Sparkles size={19} aria-hidden /> Yapay zekâyı dene</h2>
      <p className="commerce-help">Tanımlı her sağlayıcıya küçük bir deneme isteği gönderir. Anahtarlar gösterilmez.</p>
      <button type="button" className="commerce-button" disabled={busy} onClick={run}>{busy ? "Deneniyor…" : "Yapay zekâyı dene"}</button>
      {error && <p role="alert" className="commerce-error">{error}</p>}
      {state && !state.configured && <p role="status" className="commerce-error">Yapay zekâ anahtarı bu yayında görünmüyor. Vercel&apos;e ekledikten sonra yeniden deploy et.</p>}
      {state?.results.length ? <ul className="setup-list" role="status">{state.results.map(r => (
        <li key={r.provider} className={`setup-item is-${r.ok ? "ok" : "fail"}`}><div><p className="setup-title"><strong>{r.provider === "anthropic" ? "Anthropic" : "OpenAI"} · {r.model}</strong><span className="setup-badge">{r.ok ? "Çalışıyor" : `Hata${r.httpStatus ? ` ${r.httpStatus}` : ""}`}</span></p><p>{hint(r)} ({Math.round(r.ms / 100) / 10} sn)</p></div></li>
      ))}</ul> : null}
    </section>
  );
}
