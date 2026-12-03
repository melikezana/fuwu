"use client";

import { useState, type FormEvent } from "react";

/**
 * KVKK md. 11: hesabın ve kişisel verilerin silinmesi talebi. Talep destek kutusuna düşer; yasal saklama
 * süresi olan kayıtlar (fatura, sipariş) hariç veriler silinir ve sonuç e-postayla bildirilir.
 */
export function AccountDeletionRequest({ email }: { email: string | null }) {
  const [state, setState] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const address = String(data.get("email") ?? "").trim();
    const reason = String(data.get("reason") ?? "").trim();
    if (!data.get("confirm")) { setState({ tone: "error", text: "Devam etmek için onay kutusunu işaretle." }); return; }
    setBusy(true); setState(null);
    try {
      const response = await fetch("/api/support/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: "KVKK · Hesap ve veri silme talebi", email: address, message: `Hesabımın ve kişisel verilerimin silinmesini talep ediyorum.${reason ? `\n\nNot: ${reason}` : ""}` }) });
      const body = await response.json().catch(() => ({}));
      setState(response.ok ? { tone: "ok", text: "Talebin alındı. En geç 30 gün içinde e-postayla dönüş yapılır; açık siparişin varsa önce tamamlanır." } : { tone: "error", text: body.message || "Talep gönderilemedi. Biraz sonra tekrar dene." });
    } catch {
      setState({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." });
    } finally { setBusy(false); }
  }
  return (
    <details className="account-delete">
      <summary>Hesabımı ve verilerimi silmek istiyorum</summary>
      <form className="fusion-form" onSubmit={submit}>
        <p className="commerce-help">Talebin KVKK kapsamında incelenir. Yasal olarak saklanması gereken sipariş ve fatura kayıtları dışındaki verilerin silinir; açık bir siparişin varsa önce tamamlanır. Sonuç e-postayla bildirilir.</p>
        <label className="commerce-field">Sana ulaşacağımız e-posta<input name="email" type="email" required defaultValue={email ?? ""} autoComplete="email" maxLength={254} /></label>
        <label className="commerce-field">Eklemek istediğin not (isteğe bağlı)<textarea name="reason" rows={3} maxLength={500} /></label>
        <label className="commerce-checkbox"><input name="confirm" type="checkbox" /> Hesabımın kapatılmasını ve verilerimin silinmesini istiyorum.</label>
        {state ? <p className={state.tone === "ok" ? "commerce-notice" : "commerce-error"} role={state.tone === "ok" ? "status" : "alert"}>{state.text}</p> : null}
        <button className="commerce-secondary" disabled={busy}>{busy ? "Gönderiliyor…" : "Silme talebini gönder"}</button>
      </form>
    </details>
  );
}
