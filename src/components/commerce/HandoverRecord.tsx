import { ClipboardCheck } from "lucide-react";
import { buildHandoverRecord, type HandoverInput } from "@/lib/commerce/handover";

/** Teslim kaydı: iş bitince usta ve müşterinin gördüğü aynı kısa özet. Yalnızca gösterir; veri yazmaz. */
export function HandoverRecord(props: HandoverInput) {
  const record = buildHandoverRecord(props);
  if (!record) return null;
  return (
    <section className="commerce-panel handover-record" aria-labelledby="handover-title">
      <h2 id="handover-title"><ClipboardCheck size={20} aria-hidden /> Teslim kaydı · FUWU {record.code}</h2>
      <p className="commerce-help">Usta ve müşteri aynı kaydı görür.</p>
      <dl className="commerce-order-details">
        {record.lines.map(line => <div key={line.label}><dt>{line.label}</dt><dd className={line.missing ? "handover-missing" : undefined}>{line.value}</dd></div>)}
      </dl>
      {record.hint && <p className="commerce-notice">{record.hint}</p>}
    </section>
  );
}
