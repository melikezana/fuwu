import { Sparkles } from "lucide-react";
import type { ProviderBrief } from "@/lib/ai/provider-brief";

/** Usta: Fuwi'nin bilgi tabanından iş öncesi not. Kesin teşhis değil; kapıda doğrulanır. */
export function ProviderBriefPanel({ brief }: { brief: ProviderBrief }) {
  const riskLabel = brief.risk === "CRITICAL" ? "Kritik" : brief.risk === "HIGH" ? "Yüksek" : brief.risk === "MODERATE" ? "Orta" : "Düşük";
  return (
    <section className="commerce-panel provider-brief" aria-labelledby="provider-brief-title">
      <h2 id="provider-brief-title"><Sparkles aria-hidden size={22} /> Fuwi notu · {brief.title}</h2>
      <p className="commerce-help">Kesin teşhis değil, bilgi tabanından olası tablo. Risk: {riskLabel}. Kapıda doğrula.</p>
      <div className="job-kit-grid">
        <div>
          <h3>Olası nedenler</h3>
          <ul>{brief.likelyCauses.map(item => <li key={item}>{item}</li>)}</ul>
        </div>
        <div>
          <h3>Önce bak</h3>
          <ul>{brief.checkFirst.map(item => <li key={item}>{item}</li>)}</ul>
          {brief.askCustomer.length > 0 && <><h3>Müşteriye sor</h3><ul>{brief.askCustomer.map(item => <li key={item}>{item}</li>)}</ul></>}
        </div>
        <div>
          {brief.materials.length > 0 && <><h3>Muhtemel malzeme</h3><ul>{brief.materials.map(item => <li key={item}>{item}</li>)}</ul></>}
          <h3>Fiyatı etkiler</h3>
          <ul>{brief.priceFactors.map(item => <li key={item}>{item}</li>)}</ul>
        </div>
      </div>
      <p className="commerce-help"><strong>Müşteriye söyleyebilirsin:</strong> “{brief.plainForCustomer}”</p>
    </section>
  );
}
