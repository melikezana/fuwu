import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, KeyRound, MessageSquareQuote, ReceiptText, ShieldCheck, Wrench } from "lucide-react";
import { FuwiMascot } from "@/components/ai/FuwiMascot";
import { OpenAssistantButton } from "@/components/home/OpenAssistantButton";
import { appRoutes } from "@/lib/constants/navigation";

// Adım görselleri kategori kutucuklarıyla aynı seriden: aynı ışık, açı ve FUWU turuncusu.
const guideSteps = [
  { label: "Hizmeti seç", art: "/images/categories/adim-sec.webp" },
  { label: "Saatini al", art: "/images/categories/adim-saat.webp" },
  { label: "Güvenle öde", art: "/images/categories/adim-ode.webp" },
] as const;

/** Üç adımda satın alma: okumadan anlaşılan yol haritası. */
export function AppGuide() {
  return (
    <section aria-label="Nasıl çalışır" className="app-section" id="how-it-works">
      <ol className="app-guide">
        {guideSteps.map(({ art, label }, index) => (
          <li key={label}>
            <span className="app-guide-icon has-art"><Image alt="" className="app-guide-art" draggable={false} height={132} loading="eager" sizes="44px" src={art} width={132} /><b>{index + 1}</b></span>
            <span>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const promos = [
  { tone: "navy", icon: ReceiptText, title: "Fiyat baştan belli", text: "Ödeme ekranında sürpriz yok.", cta: "Hizmetlere bak", href: appRoutes.catalog },
  { tone: "green", icon: ShieldCheck, title: "Paran güvende", text: "İş bitip sen onaylayana kadar ustaya geçmez.", cta: "Nasıl?", href: appRoutes.trustCenter },
  { tone: "orange", icon: Wrench, title: "Usta mısın?", text: "Hizmetini FUWU’da sat, takvimini yönet.", cta: "Usta ol", href: appRoutes.providerApplication },
] as const;

/** Kaydırmalı kampanya/bilgi kartları. */
export function AppPromos() {
  return (
    <section aria-label="FUWU ile" className="app-section">
      <ul className="app-rail app-promos">
        {promos.map(({ tone, icon: Icon, title, text, cta, href }) => (
          <li className="app-rail-item is-wide" key={title}>
            <Link className={`app-promo is-${tone}`} href={href}>
              <span className="app-promo-icon"><Icon aria-hidden size={22} /></span>
              <strong>{title}</strong>
              <span>{text}</span>
              <span className="app-promo-cta">{cta}<ArrowRight aria-hidden size={15} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Ne lazım bilmeyen için yönlendirme: Fuwi'ye anlat. */
export function AppFuwiCard() {
  return (
    <section aria-labelledby="app-fuwi-title" className="app-section">
      <div className="app-fuwi">
        <FuwiMascot className="app-fuwi-mascot" decorative />
        <div className="app-fuwi-text">
          <h2 id="app-fuwi-title">Ne lazım, emin değil misin?</h2>
          <p>Yaz ya da fotoğraf çek; Fuwi doğru hizmeti bulsun.</p>
        </div>
        <OpenAssistantButton className="app-fuwi-button" label="Fuwi’ye sor" />
      </div>
      <p className="app-footnote">Fuwi bir yapay zekâ asistanıdır. Acil durumda 112’yi, gaz kokusunda 187’yi ara.</p>
    </section>
  );
}

const trust = [
  { icon: ReceiptText, label: "Fiyat baştan belli" },
  { icon: BadgeCheck, label: "Usta kimliğiyle gelir" },
  { icon: KeyRound, label: "İş, senin kodunla kapanır" },
  { icon: MessageSquareQuote, label: "Yorumlar gerçek" },
] as const;

/** Güven vaatleri: tek satır ikon + kısa etiket; ayrıntı Güven Merkezi'nde. */
export function AppTrustStrip() {
  return (
    <section aria-labelledby="app-trust-title" className="app-section" id="trust">
      <div className="app-section-head">
        <h2 id="app-trust-title">Neden FUWU?</h2>
        <Link href={appRoutes.trustCenter}>Detay</Link>
      </div>
      <ul className="app-trust">
        {trust.map(({ icon: Icon, label }) => (
          <li key={label}><span><Icon aria-hidden size={20} /></span>{label}</li>
        ))}
      </ul>
    </section>
  );
}
