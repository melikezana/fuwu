import { ArrowRight, CalendarClock, KeyRound, MapPinned, ReceiptText, Search, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { onlineCardLive, paymentCopy } from "@/lib/commerce/payment-copy";
import Link from "next/link";
import { appRoutes } from "@/lib/constants/navigation";
import { OpenAssistantButton } from "@/components/home/OpenAssistantButton";

// Uygulamadaki sade dil: 3D görsel ve maskot yok; ince çizgi ikon, kısa metin, yumuşak gölgeli yüzeyler.

const promises = [
  { icon: ReceiptText, label: "Sabit fiyat" },
  { icon: ShieldCheck, label: "Güvenli ödeme" },
  { icon: MapPinned, label: "Konum ve kodla başlar" },
] as const;

/** Ana kartın hemen altındaki tek satır güven vaadi (ayrıntı Güven Merkezi'nde). */
export function AppPromises() {
  return (
    <section aria-label="FUWU güvencesi" className="app-promises" id="trust">
      <ul>
        {promises.map(({ icon: Icon, label }) => <li key={label}><Link href={appRoutes.trustCenter}><Icon aria-hidden size={15} />{label}</Link></li>)}
      </ul>
      <Link href={appRoutes.trustCenter}>Nasıl korunuyorum?</Link>
    </section>
  );
}

/** Nasıl çalışır: dört adım, numaralı ve sade. Ödeme adımı gerçek duruma göre (şimdilik kapıda nakit/IBAN). */
export function AppHowItWorks() {
  const pay = paymentCopy();
  const card = onlineCardLive();
  const steps = [
    { icon: Search, title: "Hizmetini seç", text: "Fiyat baştan belli; teklif beklemek yok." },
    { icon: CalendarClock, title: "Saatini al", text: "Ustanın gerçek takviminden; randevun anında kesinleşir." },
    { icon: KeyRound, title: "Kapıda kodla başlar", text: "Usta yanına gelince kapı kodun açılır; doğru kişi olduğunu bilirsin." },
    { icon: ShieldCheck, title: pay.journeyTitle, text: card ? "Paran iş bitip sen onaylayana kadar güvencede." : "Nakit ya da IBAN; iş bitmeden ödeme yok." },
  ];
  return (
    <section aria-labelledby="app-how-title" className="app-section" id="how-it-works">
      <div className="app-section-head"><h2 id="app-how-title">Nasıl çalışır?</h2></div>
      <ol className="app-steps">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <li key={title}>
            <span className="app-step-icon"><Icon aria-hidden size={18} /></span>
            <span className="app-step-text"><small>{`0${index + 1}`}</small><strong>{title}</strong><span>{text}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Ne lazım bilmeyen için yapay zekâ girişi: lacivert, tek satır. */
export function AppFuwiCard() {
  return (
    <section aria-labelledby="app-fuwi-title" className="app-section">
      <div className="app-fuwi">
        <span aria-hidden className="app-fuwi-mark"><Sparkles size={20} /></span>
        <div className="app-fuwi-text">
          <h2 id="app-fuwi-title">Hangisi lazım, emin değil misin?</h2>
          <p>Yaz ya da fotoğraf çek; Fuwi AI doğru hizmeti bulsun.</p>
        </div>
        <OpenAssistantButton className="app-fuwi-button" label="Fuwi AI’ya sor" />
      </div>
      <p className="app-footnote">Fuwi bir yapay zekâ asistanıdır. Acil durumda 112’yi, gaz kokusunda 187’yi ara.</p>
    </section>
  );
}

/** Usta olmak isteyen için açık giriş: Fuwi'de tek sohbetlik başvuruyu açar (giriş → bilgiler → belgeler → Face ID). */
export function AppProviderCta() {
  return (
    <section aria-labelledby="app-provider-cta-title" className="app-section">
      <Link className="app-provider-cta" href={appRoutes.providerChat}>
        <span aria-hidden className="app-provider-cta-mark"><Wrench size={20} /></span>
        <span className="app-provider-cta-text">
          <strong id="app-provider-cta-title">Usta mısın? FUWU’dan iş al</strong>
          <span>Tek sohbette başvur. Fiyatını ve saatlerini sen belirle.</span>
        </span>
        <span className="app-provider-cta-go">Usta ol<ArrowRight aria-hidden size={16} /></span>
      </Link>
    </section>
  );
}
