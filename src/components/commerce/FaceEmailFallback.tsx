"use client";

import { MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPublicErrorMessage } from "@/lib/errors";
import { verifyFaceByEmail, startEmailReauth } from "@/lib/trust/passkey-client";
import { signInWithEmailMagicLink, verifyEmailOtp } from "@/services/auth";

/**
 * Face ID yedek yolu: passkey desteklemeyen telefon/tarayıcıda usta e-postasındaki 6 haneli kodla kimliğini
 * yeniden doğrular; sunucu bunu 10 dakikalık cihaz onayı olarak yazar. Passkey çalışıyorsa bu yol gösterilmez.
 */
export function FaceEmailFallback({ orderId, onVerified }: { orderId: string; onVerified: (result: { device: string; valid_until: string }) => void }) {
  const [email, setEmail] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    const client = createSupabaseBrowserClient();
    if (!client) return;
    void client.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);
  async function send() {
    if (!email || busy) return;
    setBusy(true); setNote(null);
    try { await startEmailReauth(orderId); await signInWithEmailMagicLink(email, `${window.location.origin}/auth/callback`); setSent(true); setNote(`Kod ${email} adresine gönderildi. Gelmediyse gereksiz (spam) klasörüne bak.`); }
    catch (error) { setNote(getPublicErrorMessage(error, "Kod gönderilemedi. Biraz sonra tekrar dene.")); }
    finally { setBusy(false); }
  }
  async function verify() {
    if (!email || busy || code.length < 6) return;
    setBusy(true); setNote(null);
    try {
      await verifyEmailOtp(email, code);
      const result = await verifyFaceByEmail(orderId);
      onVerified(result);
      setNote("Doğrulandı.");
    } catch (error) { setNote(getPublicErrorMessage(error, "Kod hatalı ya da süresi dolmuş. Yeni kod iste.")); }
    finally { setBusy(false); }
  }
  if (!email) return <p className="commerce-help">Hesabında e-posta yok; yedek doğrulama için destek ekibine yaz.</p>;
  return (
    <div className="face-email-fallback" data-testid="face-email-fallback">
      <p className="commerce-help"><MailCheck size={16} aria-hidden /> Face ID bu telefonda çalışmıyorsa e-postandaki kodla doğrula.</p>
      {!sent ? (
        <button type="button" className="commerce-secondary" disabled={busy} onClick={send} data-testid="face-email-send">E-postama kod gönder</button>
      ) : (
        <form className="face-email-form" onSubmit={event => { event.preventDefault(); void verify(); }}>
          <label className="commerce-field">E-postadaki 6 haneli kod<input className="premium-control" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} data-testid="face-email-code" /></label>
          <button type="submit" className="commerce-button" disabled={busy || code.length < 6} data-testid="face-email-verify">Kodla doğrula</button>
          <button type="button" className="commerce-secondary" disabled={busy} onClick={send}>Yeni kod</button>
        </form>
      )}
      {note && <p role="status" className="commerce-help">{note}</p>}
    </div>
  );
}
