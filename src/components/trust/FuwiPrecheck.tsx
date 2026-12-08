import { Sparkles } from "lucide-react";
import type { Precheck } from "@/lib/trust/precheck";
import { CopyText } from "@/components/trust/CopyText";

const verdictLabel: Record<Precheck["verdict"], string> = { ready: "Onaya hazır", review: "İncelemeni bekliyor", incomplete: "Eksik var" };

/**
 * Admin başvuru dosyasında Fuwi ön kontrolü. Yalnızca gösterir; onay, eksik isteme ve ret
 * kararları aşağıdaki mevcut formlardan verilir. "Karar her zaman admin'de."
 */
export function FuwiPrecheck({ precheck, phone }: { precheck: Precheck; phone: string | null }) {
  const smsPhone = phone?.replace(/[^\d+]/g, "") ?? "";
  return (
    <section className="commerce-panel fuwi-precheck" aria-labelledby="fuwi-precheck-title">
      <header className="fuwi-precheck-head">
        <h2 id="fuwi-precheck-title"><Sparkles size={20} aria-hidden /> Fuwi ön kontrol</h2>
        <span className={`fuwi-precheck-badge is-${precheck.verdict}`}>{verdictLabel[precheck.verdict]} · {precheck.ready}/{precheck.total}</span>
      </header>
      <ul className="fuwi-precheck-list">
        {precheck.items.map(item => (
          <li key={item.key}>
            <span className="fuwi-precheck-label">{item.label}</span>
            <span className="fuwi-precheck-status">
              <span className={`is-${item.tone}`}>{item.status}</span>
              {item.href && <a href={item.href} target="_blank" rel="noreferrer">Aç</a>}
            </span>
          </li>
        ))}
      </ul>
      {precheck.requestMessage && (
        <div className="fuwi-precheck-request">
          <p className="commerce-help">Eksik iste: hazır mesaj</p>
          <p>{precheck.requestMessage}</p>
          <div className="fusion-actions">
            <CopyText text={precheck.requestMessage} label="Mesajı kopyala" />
            {smsPhone.length >= 10 && <a className="commerce-secondary" href={`sms:${smsPhone}?&body=${encodeURIComponent(precheck.requestMessage)}`}>SMS ile gönder</a>}
          </div>
        </div>
      )}
      <p className="commerce-help">Fuwi belge içeriğini okumaz; kayıtları kontrol eder. Belgeyi &quot;Aç&quot; ile sen incelersin. Karar her zaman admin&apos;de.</p>
    </section>
  );
}
