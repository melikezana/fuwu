"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, ScanFace, UsersRound } from "lucide-react";

export type CrewInfo = { name: string; faceReady: boolean; role: "usta" | "cirak" | "yardimci"; adultAttested: boolean; qualified: boolean; decision: "pending" | "approved" | "rejected" };
const roleLabel: Record<CrewInfo["role"], string> = { usta: "Usta", cirak: "Çırak", yardimci: "Yardımcı personel" };

/**
 * Müşteri: "Bu işe usta yerine ekibinden X gelecek" → önceden görür, onaylar ya da reddeder.
 * Reddederse atama kalkar, ana usta kendisi gelir (ya da başka birini atar → yeni onay). Habersiz kişi değişimi yoktur.
 * Kimlik (cihaz/Face ID) ile mesleki yeterlilik ayrı gösterilir.
 */
export function CrewDecision({ orderId, crew, providerName, canDecide }: { orderId: string; crew: CrewInfo; providerName: string; canDecide: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function decide(decision: "approved" | "rejected") {
    if (decision === "rejected" && !window.confirm(`${crew.name} için onay vermeyeceksin; iş ${providerName} tarafından yapılır ya da usta başka birini önerir. Devam edilsin mi?`)) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}/crew`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage({ tone: "error", text: body.message || "Karar kaydedilemedi; sayfayı yenileyip tekrar dene." }); return; }
      setMessage({ tone: "ok", text: decision === "approved" ? `${crew.name} onaylandı. Kapıda Face ID ile doğrulanacak.` : `Onay verilmedi; ${providerName} haberdar edildi.` });
      router.refresh();
    } catch { setMessage({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." }); } finally { setBusy(false); }
  }

  return (
    <section className="commerce-panel crew-decision" aria-labelledby={`crew-decision-${orderId}`}>
      <h2 id={`crew-decision-${orderId}`}><UsersRound size={19} aria-hidden /> Bu işe kim gelecek?</h2>
      <p className="crew-decision-person"><strong>{crew.name}</strong> · {roleLabel[crew.role]} · {providerName} ekibinden</p>
      <ul className="crew-decision-checks">
        <li><ScanFace size={16} aria-hidden /> Kimlik: {crew.faceReady ? "kendi telefonunda Face ID / parmak izi kayıtlı; kapıda bununla doğrulanır" : "cihaz doğrulaması henüz yok"}</li>
        <li><BadgeCheck size={16} aria-hidden /> Mesleki yeterlilik: {crew.qualified ? "bu hizmet için ustası tarafından yetkin işaretlendi" : "ustası bu hizmet için ayrıca işaretlemedi"}</li>
        <li>Yetişkin beyanı: {crew.adultAttested ? "var" : "yok"}</li>
      </ul>
      {crew.decision === "pending" && canDecide && <>
        <p className="commerce-help">Onay vermezsen iş {providerName} tarafından yapılır ya da usta başka birini önerir. Habersiz kişi değişimi olmaz.</p>
        <div className="crew-decision-actions">
          <button type="button" className="commerce-button" disabled={busy} onClick={() => void decide("approved")}>Gelecek kişiyi onayla</button>
          <button type="button" className="commerce-secondary" disabled={busy} onClick={() => void decide("rejected")}>Kabul etmiyorum</button>
        </div>
      </>}
      {crew.decision === "pending" && !canDecide && <p className="commerce-help">Müşteri onayı bekleniyor.</p>}
      {crew.decision === "approved" && <p className="commerce-notice" role="status">Onaylandı · kapıda Face ID ile doğrulanır.</p>}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "commerce-error" : "commerce-notice"}>{message.text}</p>}
    </section>
  );
}
