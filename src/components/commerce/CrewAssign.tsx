"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ScanFace, UsersRound } from "lucide-react";

type Choices = { provider: string; editable: boolean; assigned: string | null; decision: "pending" | "approved" | "rejected" | null; category: string | null; members: { id: string; name: string; faceReady: boolean; role: "usta" | "cirak" | "yardimci"; eligible: boolean; reason: string | null }[] };
const roleLabel = { usta: "Usta", cirak: "Çırak", yardimci: "Yardımcı" };

// "Bu işe kim gidecek?" Usta işi ekibinden Face ID'si kayıtlı birine atar; müşteri gelecek kişinin adını görür,
// işe başlarken yalnızca o kişinin telefonundaki Face ID / parmak izi onayı geçerli olur.
export function CrewAssign({ orderId }: { orderId: string }) {
  const [choices, setChoices] = useState<Choices | null>(null);
  const [value, setValue] = useState("self");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/commerce/orders/${orderId}/crew`, { cache: "no-store" }).then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => {
      if (!alive || !ok) return;
      setChoices(d as Choices);
      setValue((d as Choices).assigned ?? "self");
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [orderId]);

  if (!choices) return null;
  if (!choices.members.length) {
    return <section className="commerce-panel crew-assign"><h2><UsersRound size={19} aria-hidden /> Bu işe kim gidecek?</h2><p className="commerce-help">İşi çırağına ya da kalfana göndermek için önce onu ekibine ekle. Ekip üyesi kendi telefonunda Face ID kaydeder; müşteri gelecek kişiyi adıyla görür.</p><Link className="commerce-secondary" href="/provider-dashboard/team#ekip">Ekibimi yönet</Link></section>;
  }

  async function save(next: string) {
    setValue(next); setBusy(true); setMessage(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}/crew`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId: next === "self" ? null : next }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setValue(choices?.assigned ?? "self"); setMessage({ tone: "error", text: body.message || "Atama kaydedilemedi." }); return; }
      setChoices(current => current ? { ...current, assigned: body.assigned ?? null, decision: body.decision ?? null } : current);
      const person = choices?.members.find(m => m.id === next)?.name;
      setMessage({ tone: "ok", text: person ? `${person} önerildi. Müşteri onaylayınca işi görür ve gider; kapıda bu kişinin Face ID onayı istenir.` : "İş sana geri alındı." });
    } catch { setValue(choices?.assigned ?? "self"); setMessage({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." }); } finally { setBusy(false); }
  }

  return (
    <section className="commerce-panel crew-assign" aria-labelledby={`crew-${orderId}`}>
      <h2 id={`crew-${orderId}`}><UsersRound size={19} aria-hidden /> Bu işe kim gidecek?</h2>
      <fieldset className="crew-options" disabled={busy || !choices.editable}>
        <legend className="sr-only">İşe gidecek kişi</legend>
        <label className="crew-option"><input type="radio" name={`crew-${orderId}`} value="self" checked={value === "self"} onChange={() => save("self")} /> <span>Ben gideceğim<small>{choices.provider}</small></span></label>
        {choices.members.map(member => (
          <label key={member.id} className="crew-option"><input type="radio" name={`crew-${orderId}`} value={member.id} checked={value === member.id} disabled={!member.eligible} onChange={() => save(member.id)} /> <span>{member.name} <em className="crew-role">{roleLabel[member.role]}</em><small>{member.eligible ? (member.faceReady ? "Face ID hazır · müşteri onayıyla gider" : "") : member.reason}</small></span></label>
        ))}
      </fieldset>
      {choices.assigned && choices.decision === "pending" && <p className="commerce-help">Müşteri onayı bekleniyor; onaylayınca üye işi telefonunda görür.</p>}
      {choices.assigned && choices.decision === "approved" && <p className="commerce-help">Müşteri onayladı.</p>}
      {!choices.editable && <p className="commerce-help">İşe başlandıktan sonra atama değiştirilemez.</p>}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "commerce-error" : "commerce-notice"}>{message.text}</p>}
    </section>
  );
}
