"use client";

import Link from "next/link";
import { Clock3 } from "lucide-react";
import { ServicePhoto } from "@/components/ui/ServicePhoto";
import { useDistrictPreference, withDistrict } from "@/lib/app/district-preference";
import { appRoutes } from "@/lib/constants/navigation";
import { money } from "@/lib/commerce/display";
import type { AppRailService } from "@/lib/app/rail-services";


/** Yatay kaydırılan, satın alınabilir hizmet kartları (uygulama vitrini). */
export function AppServiceRail({ services, districts }: { services: AppRailService[]; districts: string[] }) {
  const [district] = useDistrictPreference(districts);
  if (!services.length) return null;
  return (
    <section aria-labelledby="app-services-title" className="app-section">
      <div className="app-section-head">
        <h2 id="app-services-title">Hemen satın al</h2>
        <Link href={withDistrict(appRoutes.catalog, district)}>Tümü</Link>
      </div>
      <ul className="app-rail" aria-label="Satın alınabilir hizmetler">
        {services.map((service, index) => (
          <li className="app-rail-item" key={service.id}>
            <Link className="app-service-card" href={withDistrict(`/services/${service.slug}`, district)} prefetch={false}>
              <span className="app-service-photo">
                <ServicePhoto keys={[service.slug, service.categorySlug]} label={service.name} preload={index === 0} sizes="(max-width: 767px) 64vw, 260px" src={service.imageUrl} />
                {service.diagnostic ? <span className="app-photo-badge">Yerinde tespit</span> : null}
              </span>
              <span className="app-service-body">
                <strong className="app-service-name">{service.name}</strong>
                <span className="app-service-meta"><Clock3 aria-hidden size={13} />{service.durationMinutes} dk</span>
                <span className="app-service-price">{service.fixedPrice ? null : <small>Başlangıç</small>}{money(service.priceMinor)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
