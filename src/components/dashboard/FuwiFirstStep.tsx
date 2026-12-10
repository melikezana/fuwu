import Link from "next/link";
import { Sparkles } from "lucide-react";
import type { PartnerReadiness } from "@/lib/providers/readiness";

/**
 * Ustanın ilk girişi: mağazası boşsa panelin en üstünde tek iş görünür. Hizmet, fiyat, ilçe ve saati
 * Fuwi'ye tek cümleyle yazar ya da söyler; Fuwi taslağı hazırlar, usta onaylar. Mağaza dolunca kart kaybolur.
 */
export function FuwiFirstStep({ readiness }: { readiness: PartnerReadiness }) {
  const noServices = readiness.service_count === 0;
  const noHours = readiness.calendar_days === 0;
  if (!noServices && !noHours) return null;
  return (
    <section className="commerce-panel fuwi-first-step" aria-labelledby="fuwi-first-step-title">
      <p className="commerce-eyebrow">İLK ADIM</p>
      <h2 id="fuwi-first-step-title"><Sparkles size={21} aria-hidden /> {noServices ? "Mağazanı 1 dakikada kur" : "Çalışma saatlerini ekle"}</h2>
      <p>{noServices
        ? "Müşteriler seni ancak hizmetin ve fiyatın olunca görebilir. Fuwi'ye ne iş yaptığını, fiyatını, çalıştığın ilçeleri ve saatlerini kendi cümlenle yaz ya da söyle; mağazanı o kursun, sen onayla."
        : "Hizmetlerin hazır. Müşterinin randevu alabilmesi için hangi gün ve saatlerde çalıştığını Fuwi'ye söylemen yeterli."}</p>
      <p className="commerce-help">Örnek: &quot;Musluk montajı 750 TL, Kadıköy ve Üsküdar, hafta içi 9-18.&quot;</p>
      <Link className="commerce-button" href="/provider-dashboard/store">Fuwi ile {noServices ? "mağazanı kur" : "saatlerini ekle"}</Link>
    </section>
  );
}
