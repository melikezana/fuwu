import Link from "next/link";
import { Star } from "lucide-react";
import { ProviderAvatar } from "@/components/providers/ProviderAvatar";
import { appRoutes } from "@/lib/constants/navigation";
import type { Provider } from "@/types/provider";

export function RailHead({ title, href, linkLabel }: { title: string; href: string; linkLabel: string }) {
  return (
    <div className="app-section-head">
      <h2 id="app-providers-title">{title}</h2>
      <Link href={href}>{linkLabel}</Link>
    </div>
  );
}

/** Yayımlı gerçek ustalar: avatar, uzmanlık, puan. */
export function AppProviderRail({ providers }: { providers: Provider[] }) {
  if (!providers.length) return null;
  return (
    <section aria-labelledby="app-providers-title" className="app-section">
      <RailHead href={appRoutes.providers} linkLabel="Tümü" title="Ustalar" />
      <ul className="app-rail" aria-label="Öne çıkan ustalar">
        {providers.map(provider => {
          const rated = provider.reviewCount > 0 && Number.isFinite(provider.rating) && provider.rating > 0;
          return (
            <li className="app-rail-item is-narrow" key={provider.id}>
              <Link className="app-provider-card" href={`${appRoutes.providers}/${provider.id}`} prefetch={false}>
                <ProviderAvatar className="app-provider-avatar" provider={provider} />
                <strong>{provider.name || "Usta profili"}</strong>
                <span className="app-provider-trade">{provider.category}</span>
                <span className="app-provider-rating">
                  {rated ? <><Star aria-hidden className="fill-current" size={13} />{provider.rating.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}<small>({provider.reviewCount})</small></> : <small>Yeni usta</small>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
