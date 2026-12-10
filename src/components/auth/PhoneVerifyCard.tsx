"use client";

import { type FormEvent, useEffect, useState } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { sanitizePhone } from "@/lib/validations/phone";
import { createClient } from "@/lib/supabase/client";

type AuthError = { code?: string; status?: number; message?: string };

export function phoneLinkError(error: AuthError) {
  const code = error.code ?? "";
  if (code === "phone_exists" || /already.*registered/i.test(error.message ?? "")) return "Bu numara başka bir FUWU hesabına bağlı. O numarayla giriş yapabilirsin.";
  if (code.startsWith("over_sms_send_rate_limit") || error.status === 429) return "Çok sık kod istendi. Bir dakika sonra tekrar dene.";
  if (code === "otp_expired") return "Kodun süresi doldu. Yeni kod iste.";
  if (code === "sms_send_failed" || code === "phone_provider_disabled" || (error.status ?? 0) >= 500) return "SMS şu anda gönderilemiyor. Biraz sonra tekrar dene.";
  return "";
}

/** E-posta/Google hesabına telefon bağlar: doğrulandıktan sonra aynı hesaba numarayla da girilir. */
export function PhoneVerifyCard() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function send(target: string) {
    const db = createClient(); if (!db) return;
    const { error } = await db.auth.updateUser({ phone: target });
    if (error) { setMessage(phoneLinkError(error) || "Kod gönderilemedi. Tekrar dene."); return; }
    setSentTo(target); setCode(""); setWait(60); setMessage("Telefonuna gelen 6 haneli kodu yaz.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      if (!sentTo) {
        const target = sanitizePhone(phone);
        if (!/^\+905\d{9}$/.test(target)) { setMessage("Cep numaranı 05XX XXX XX XX biçiminde yaz."); return; }
        await send(target);
        return;
      }
      if (!/^\d{6}$/.test(code)) { setMessage("6 haneli kodu yaz."); return; }
      const db = createClient(); if (!db) return;
      const { error } = await db.auth.verifyOtp({ phone: sentTo, token: code, type: "phone_change" });
      if (error) { setMessage(phoneLinkError(error) || "Kod doğrulanamadı. Kodu kontrol et ya da yenisini iste."); return; }
      setDone(true); setMessage("Telefonun doğrulandı. Artık numaranla da giriş yapabilirsin.");
    } catch {
      setMessage("Doğrulama hizmetine ulaşılamadı. Tekrar dene.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="commerce-panel" aria-labelledby="phone-verify-title">
      <h2 id="phone-verify-title"><Smartphone aria-hidden size={22} /> Telefonunu doğrula</h2>
      <p className="commerce-help">Doğrulanan numarayla uygulamaya şifresiz, SMS koduyla girersin. Usta da randevuda sana bu numaradan ulaşır.</p>
      {done ? <p className="login-status is-success" role="status">{message}</p> : (
        <form className="login-form" noValidate onSubmit={submit}>
          <label className="login-label" htmlFor="phone-verify-input">{sentTo ? "SMS ile gelen kod" : "Cep telefonun"}</label>
          <input
            autoComplete={sentTo ? "one-time-code" : "tel"}
            className="login-input"
            disabled={busy}
            id="phone-verify-input"
            inputMode={sentTo ? "numeric" : "tel"}
            maxLength={sentTo ? 6 : 20}
            onChange={(event) => sentTo ? setCode(event.target.value.replace(/\D/g, "").slice(0, 6)) : setPhone(event.target.value)}
            placeholder={sentTo ? "••••••" : "05XX XXX XX XX"}
            value={sentTo ? code : phone}
          />
          <button className="login-submit" disabled={busy} type="submit">
            {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
            {sentTo ? "Doğrula" : "Kod gönder"}
          </button>
          {sentTo ? (
            <div className="login-otp-actions">
              <button disabled={busy} onClick={() => { setSentTo(null); setCode(""); setMessage(""); }} type="button">Numarayı değiştir</button>
              <button disabled={busy || wait > 0} onClick={() => { setBusy(true); void send(sentTo).finally(() => setBusy(false)); }} type="button">
                {wait > 0 ? `Kodu tekrar gönder (${wait} sn)` : "Kodu tekrar gönder"}
              </button>
            </div>
          ) : null}
          <p aria-live="polite" className={message ? "login-status is-info" : "sr-only"} role="status">{message}</p>
        </form>
      )}
    </section>
  );
}
