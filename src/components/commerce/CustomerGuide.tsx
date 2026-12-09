"use client";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

type Guide = { prepare: string[]; included: string; askedQuestions: string[]; source: "ai" | "rules" };

// Fuwi hazırlık kartı: usta gelmeden önce müşterinin yapabileceği kolay adımlar ve kapsamın sade anlatımı.
// Kart okunamazsa hiç görünmez; sipariş akışı etkilenmez.
export function CustomerGuide({ orderId }: { orderId: string }) {
  const [guide, setGuide] = useState<Guide | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/commerce/orders/${orderId}/guide`, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(data => {
      if (alive && Array.isArray(data?.guide?.prepare) && data.guide.prepare.length) setGuide(data.guide as Guide);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [orderId]);

  if (!guide) return null;
  return (
    <section className="commerce-panel job-brief" aria-labelledby={`guide-${orderId}`}>
      <h2 id={`guide-${orderId}`}><Sparkles size={19} aria-hidden /> Usta gelmeden önce</h2>
      <ul>{guide.prepare.map(item => <li key={item}>{item}</li>)}</ul>
      {guide.included && <><h3>Bu işe neler dahil</h3><p>{guide.included}</p></>}
      {guide.askedQuestions.length > 0 && <><h3>Ustan sorabilir</h3><ul>{guide.askedQuestions.map(item => <li key={item}>{item}</li>)}</ul></>}
      <p className="commerce-help">{guide.source === "ai" ? "Fuwi bu kartı siparişinden hazırladı; yerinde incelemenin yerini tutmaz." : "Fuwi'nin bu hizmet için genel önerileri."}</p>
    </section>
  );
}
