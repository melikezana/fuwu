import Image from "next/image";
import { MapPin } from "lucide-react";
import Link from "next/link";
import { RailHead } from "@/components/app/AppProviderRail";
import { DEMO_LABEL, demoProviders } from "@/lib/demo/providers";

const homePicks = ["ornek-tesisatci", "ornek-elektrikci", "ornek-temizlik"];

/** Yayımlı usta yokken ana sayfada açıkça "Örnek" etiketli profiller (uygulama vitrini). */
export function DemoProviderRail() {
  const providers = homePicks.map(slug => demoProviders.find(provider => provider.slug === slug)).filter(provider => provider !== undefined);
  if (!providers.length) return null;
  return (
    <section aria-labelledby="app-providers-title" className="app-section">
      <RailHead href="/ornek-profiller" linkLabel="Örnekler" title="Usta profilleri" />
      <ul className="app-rail" aria-label="Örnek usta profilleri">
        {providers.map(provider => (
          <li className="app-rail-item is-narrow" key={provider.slug}>
            <Link className="app-provider-card" href={`/ornek-profiller/${provider.slug}`} prefetch={false}>
              <span className="app-provider-avatar is-photo">
                <Image alt={provider.portraitAlt} fill sizes="72px" src={provider.portrait} style={{ objectFit: "cover" }} />
              </span>
              <span className="app-demo-badge">{DEMO_LABEL}</span>
              <strong>{provider.name}</strong>
              <span className="app-provider-trade">{provider.trade}</span>
              <span className="app-provider-rating"><MapPin aria-hidden size={12} /><small>{provider.district}</small></span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="app-footnote">Örnek profiller kurgudur; yapay zekâ ile hazırlanmıştır, randevu alınamaz.</p>
    </section>
  );
}
