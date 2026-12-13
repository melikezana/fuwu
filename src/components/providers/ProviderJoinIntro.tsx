import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarDays, ChevronDown, CircleCheck, Coins, Handshake } from "lucide-react";
import { paymentCopy } from "@/lib/commerce/payment-copy";
import { ProviderEarningsCalculator } from "@/components/providers/ProviderEarningsCalculator";
import { Container } from "@/components/ui/Container";

import { servicePhotos } from "@/lib/service-photos";

// Ustaların diğer platformlardaki en sık şikâyetlerine (teklif ücreti, bakiye, pazarlık,
// dönmeyen müşteri, açıklamasız hesap kapatma) birebir cevap verir.
const benefits = [
  { icon: Coins, title: "Teklif parası yok.", copy: "Bakiye yüklemezsin." },
  { icon: Handshake, title: "Pazarlık yok, boş yol yok.", copy: "Müşteri fiyatı görüp satın alır; randevu kesinleşince sipariş sana düşer." },
  { icon: CalendarDays, title: "Takvim senin.", copy: "Hangi gün, hangi saat, hangi ilçe; sen açarsın." },
  { icon: BadgeCheck, title: "Şeffaf onay.", copy: "Eksik belge varsa neyin eksik olduğunu açıkça görürsün. Habersiz hesap kapatma yok." },
];

const documents = {
  required: [
    ["T.C. kimlik kartı", "Ön ve arka yüz, okunaklı fotoğraf ya da PDF."],
    ["Adli sicil kaydı", "e-Devlet'ten barkodlu, son 3 ay içinde alınmış."],

  ],
  byCategory: [
    ["Elektrik, doğal gaz, klima", "Mesleki Yeterlilik (MYK) veya ustalık belgesi."],
    ["Yetkili servis işleri", "Markanın verdiği yetki belgesi."],
    ["Şirket veya esnafsan", "Vergi levhası ya da esnaf kaydı."],
  ],
} as const;

export function ProviderJoinIntro({ commissionPercent = 10 }: { commissionPercent?: number }) {
  return <>
    <section className="market-join-hero"><Container className="max-w-7xl market-join-grid">
      <div className="min-w-0"><p className="market-eyebrow">FUWU PARTNER</p><h1>Teklif için değil,<br />iş için öde.</h1><p className="market-join-description">{`Müşteri seni seçer, randevu kesinleşir, sen işini yaparsın. ${commissionPercent > 0 ? "Komisyon yalnızca biten işten." : "Pilot dönemde komisyon yok."}`}</p><div className="market-join-actions"><Link className="home-primary-link" href="/?fuwi=usta">Fuwi ile başvur <ArrowRight aria-hidden="true" className="size-4 shrink-0" /></Link><a className="home-text-link" href="#provider-application-form">Formla başvur</a></div></div>
      <figure className="market-join-photo"><Image alt={servicePhotos.painting.alt} fill preload sizes="(max-width: 767px) 92vw, 550px" className="object-cover" src="/images/services/provider-painting.webp" /></figure>
    </Container></section>
    <section className="market-join-benefits"><Container className="max-w-7xl"><div className="market-join-benefit-grid is-four">{benefits.map(({ icon: Icon, title, copy }) => <div key={title}><Icon aria-hidden="true" className="size-6" /><h2>{title}</h2><p>{copy}</p></div>)}</div></Container></section>
  </>;
}

export function ProviderJoinDetails({ categories, commissionPercent = 10 }: { categories: { id: string; name: string }[]; commissionPercent?: number }) {
  const questions = [
    ["Paramı nasıl alırım?", paymentCopy().earnings],
    ["Başvurudan sonra ne olur?", "Belgelerini yükler, Face ID'ni eklersin. Onaydan sonra hizmetini ve takvimini açarsın."],
    ["Komisyon ne kadar?", commissionPercent > 0 ? `Başvuru, teklif ve üyelik ücretsiz. Yalnızca tamamlanan işten %${commissionPercent} komisyon; her işte panelinde görünür.` : "Başvuru, teklif ve üyelik ücretsiz. Pilot dönemde komisyon da alınmıyor; değişirse önceden haber verilir."],
    ["Başvurmak iş garantisi sağlar mı?", "Hayır. Siparişler bölge, hizmet ve müşteri ihtiyacına göre değişir."],
  ];
  return <section className="market-join-details"><Container className="max-w-7xl"><div className="provider-join-tools"><ProviderEarningsCalculator commissionPercent={commissionPercent} /><section aria-labelledby="docs-title" className="provider-docs"><h2 id="docs-title">Gereken belgeler</h2><h3><CircleCheck aria-hidden size={18} /> Herkesten</h3><ul>{documents.required.map(([t, c]) => <li key={t}><strong>{t}</strong><span>{c}</span></li>)}</ul><h3><BadgeCheck aria-hidden size={18} /> İşine göre</h3><ul>{documents.byCategory.map(([t, c]) => <li key={t}><strong>{t}</strong><span>{c}</span></li>)}</ul><Link className="home-primary-link" href="/provider-dashboard/documents">Belgelerimi yükle <ArrowRight aria-hidden className="size-4" /></Link></section></div><div className="market-join-detail-grid"><div><p className="market-eyebrow">UZMANLIĞINA YER VAR</p><h2>Hangi alanda uzmansın?</h2><div className="market-area-tags">{categories.map(service => <Link href="#provider-application-form" key={service.id}>{service.name}<ArrowRight aria-hidden="true" className="size-3.5 shrink-0" /></Link>)}</div></div><div><p className="market-eyebrow">BAŞVURU HAKKINDA</p><h2>Sık sorulan sorular</h2><div className="home-faq-items">{questions.map(([q, a]) => <details key={q}><summary><span>{q}</span><ChevronDown aria-hidden="true" className="size-5 shrink-0" /></summary><p>{a}</p></details>)}</div></div></div></Container></section>;
}
