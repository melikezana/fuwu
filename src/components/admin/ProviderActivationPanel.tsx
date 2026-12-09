import Link from "next/link";
import { Rocket } from "lucide-react";
import { CopyText } from "@/components/trust/CopyText";
import { activationMessage, whatsappNumber, type ActivationRow } from "@/services/admin/activation";

/** Onaylı ama mağazası boş ustalar: tek dokunuşla hazır hatırlatma. */
export function ProviderActivationPanel({ rows, error }: { rows: ActivationRow[]; error: boolean }) {
  if (error) return null;
  return (
    <section className="commerce-panel" aria-labelledby="activation-title">
      <h2 id="activation-title"><Rocket size={20} aria-hidden /> Usta aktivasyonu</h2>
      {rows.length === 0 ? <p className="commerce-help">Onaylı her ustanın en az bir satılabilir hizmeti var.</p> : <>
        <p className="commerce-help">{rows.length} onaylı usta henüz hizmet ve fiyat eklemedi; müşteri onları göremiyor. Hazır mesajla hatırlat, Fuwi mağazayı tek cümleden kursun.</p>
        <ul className="fuwi-precheck-list">
          {rows.map(row => {
            const message = activationMessage(row.name);
            const phone = row.phone?.replace(/[^\d+]/g, "") ?? "";
            return (
              <li key={row.id}>
                <span className="fuwi-precheck-label"><Link href={`/admin/providers?id=${encodeURIComponent(row.id)}`}>{row.name}</Link></span>
                <span className="fuwi-precheck-status">
                  <span className="is-warn">{row.approvedDays} gündür bekliyor{row.lastActiveDays !== null ? ` · son giriş ${row.lastActiveDays} gün önce` : ""}</span>
                  <CopyText text={message} label="Mesajı kopyala" />
                  {phone.length >= 10 && <a className="commerce-secondary" href={`sms:${phone}?&body=${encodeURIComponent(message)}`}>SMS</a>}
                  {phone.length >= 10 && <a className="commerce-secondary" href={`https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                </span>
              </li>
            );
          })}
        </ul>
      </>}
    </section>
  );
}
