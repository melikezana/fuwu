"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ACCOUNT_DELETE_CONFIRMATION } from "@/lib/account/deletion";

/**
 * KVKK md. 7 ve 11, App Store 5.1.1(v), Google Play: hesap uygulama içinden anında silinir.
 * Yasal saklama süresi olan sipariş ve fatura kayıtları dışındaki kişisel veriler silinir; süren sipariş varsa
 * önce tamamlanması istenir. Sunucu kapatamazsa talep destek kutusuna yedek olarak gönderilir.
 */
export function AccountDeletionRequest({ email }: { email: string | null }) {
  const [state, setState] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const router = useRouter();

  async function sendRequest(address: string) {
    const response = await fetch("/api/support/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: "KVKK · Hesap ve veri silme talebi", email: address, message: "Hesabımın ve kişisel verilerimin silinmesini talep ediyorum. (Uygulama içi silme o an tamamlanamadı.)" }) });
    const body = await response.json().catch(() => ({}));
    setState(response.ok ? { tone: "ok", text: "Talebin alındı. En geç 30 gün içinde e-postayla dönüş yapılır." } : { tone: "error", text: body.message || "Talep gönderilemedi. Biraz sonra tekrar dene." });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!data.get("confirm")) { setState({ tone: "error", text: "Devam etmek için onay kutusunu işaretle." }); return; }
    setBusy(true); setState(null);
    try {
      if (fallback) { await sendRequest(String(data.get("email") ?? "").trim()); return; }
      const response = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: ACCOUNT_DELETE_CONFIRMATION }) });
      const body = await response.json().catch(() => ({}));
      if (response.ok) { router.replace("/hesap-silme?durum=silindi"); router.refresh(); return; }
      if (response.status === 503) setFallback(true);
      setState({ tone: "error", text: body.message || "Hesabın şu anda silinemedi. Tekrar dene." });
    } catch {
      setState({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." });
    } finally { setBusy(false); }
  }

  return (
    <details className="account-delete">
      <summary>Hesabımı ve verilerimi sil</summary>
      <form className="fusion-form" onSubmit={submit}>
        <p className="commerce-help">Hesabın hemen kapatılır; adreslerin, favorilerin, Fuwi sohbetlerin ve profil bilgilerin silinir. Yasal olarak saklanması gereken sipariş ve fatura kayıtları saklama süresi boyunca tutulur. Süren bir siparişin varsa önce tamamlanmalı ya da iptal edilmelidir. Bu işlem geri alınamaz.</p>
        {fallback ? <label className="commerce-field">Sana ulaşacağımız e-posta<input name="email" type="email" required defaultValue={email ?? ""} autoComplete="email" maxLength={254} /></label> : null}
        <label className="commerce-checkbox"><input name="confirm" type="checkbox" /> Hesabımın kalıcı olarak silinmesini istiyorum.</label>
        {state ? <p className={state.tone === "ok" ? "commerce-notice" : "commerce-error"} role={state.tone === "ok" ? "status" : "alert"}>{state.text}</p> : null}
        <button className="commerce-secondary" disabled={busy}>{busy ? "Siliniyor…" : fallback ? "Silme talebini gönder" : "Hesabımı kalıcı olarak sil"}</button>
      </form>
    </details>
  );
}
