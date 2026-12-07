"use client";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

type Brief = { summary: string; bring: string[]; askCustomer: string[]; cautions: string[]; noteTr: string | null };

// Fuwi iş özeti (Angi "AI Helper" kalıbı): müşterinin kendi cümlelerini ustanın tek bakışta anlayacağı özete çevirir.
// Yapay zekâ kapalıysa ya da müşteri not yazmadıysa hiç görünmez; statik iş kiti yine gösterilir.
export function JobBrief({ orderId }: { orderId: string }) {
  const [brief, setBrief] = useState<Brief | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/commerce/orders/${orderId}/brief`, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(data => {
      if (alive && data?.brief?.summary) setBrief(data.brief as Brief);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [orderId]);

  if (!brief) return null;
  return (
    <section className="commerce-panel job-brief" aria-labelledby={`brief-${orderId}`}>
      <h2 id={`brief-${orderId}`}><Sparkles size={19} aria-hidden /> Fuwi iş özeti</h2>
      <p>{brief.summary}</p>
      {brief.noteTr && <p className="commerce-help"><strong>Müşterinin notu (Türkçe):</strong> {brief.noteTr}</p>}
      {brief.bring.length > 0 && <><h3>Yanına al</h3><ul>{brief.bring.map(item => <li key={item}>{item}</li>)}</ul></>}
      {brief.askCustomer.length > 0 && <><h3>Kapıda sor</h3><ul>{brief.askCustomer.map(item => <li key={item}>{item}</li>)}</ul></>}
      {brief.cautions.length > 0 && <><h3>Dikkat</h3><ul>{brief.cautions.map(item => <li key={item}>{item}</li>)}</ul></>}
      <p className="commerce-help">Özet müşterinin anlatımından yapay zekâyla hazırlanır; yerinde inceleme yerine geçmez.</p>
    </section>
  );
}
