"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { UserCheck } from "lucide-react";

async function post(body: object) {
  const response = await fetch("/api/provider/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "İşlem tamamlanamadı.");
  return data;
}

/** Davet bağlantısıyla gelen kişi kendi hesabıyla ekibe katılır. */
export function JoinTeam({ token, name, provider }: { token: string; name: string; provider: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function join() {
    setBusy(true); setError("");
    try { await post({ action: "join", token }); router.replace("/ekip"); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Katılınamadı."); } finally { setBusy(false); }
  }
  return (
    <section className="commerce-panel" aria-labelledby="join-title">
      <h2 id="join-title">{provider} seni ekibine ekledi</h2>
      <p className="commerce-help">Davet adı: <strong>{name}</strong>. Katıldığında sana atanan işleri görür, işe başlarken kendi telefonunla Face ID onayı verirsin. Ücret ve hak ediş bilgileri ustanda kalır.</p>
      <button type="button" className="commerce-button" disabled={busy} onClick={join}><UserCheck size={18} aria-hidden /> {busy ? "Katılıyor…" : "Ekibe katıl"}</button>
      {error && <p role="alert" className="commerce-error">{error}</p>}
    </section>
  );
}

/** Ekip üyesi ekipten kendisi ayrılır. */
export function LeaveTeam({ provider }: { provider: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function leave() {
    if (!window.confirm(`${provider} ekibinden ayrılmak istiyor musun? Face ID cihazın da kaldırılır.`)) return;
    setBusy(true); setError("");
    try { await post({ action: "leave" }); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : "Ayrılınamadı."); } finally { setBusy(false); }
  }
  return (
    <section className="commerce-panel">
      <button type="button" className="commerce-secondary" disabled={busy} onClick={leave}>Ekipten ayrıl</button>
      {error && <p role="alert" className="commerce-error">{error}</p>}
    </section>
  );
}
