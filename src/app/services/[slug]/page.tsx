import { isUuid } from "@/lib/utils/validation";
import { notFound } from "next/navigation";
import Link from "next/link";
import { cache } from "react";
import { getCommerceCatalog as readCatalog } from "@/services/commerce";

// Meta veri ve sayfa aynı istekte kataloğu bir kez okur.
const getCommerceCatalog = cache(() => readCatalog());
import { ServiceBooking } from "@/components/commerce/ServiceBooking";
import { getServerAuthContext } from "@/services/auth/server";
import { cardCheckoutEnabled, directPurchaseEnabled, ONLINE_PURCHASE_CLOSED } from "@/lib/prelaunch";
import { getPayAtDoorEnabled } from "@/services/legal/intermediary";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";
import { localDescription, localJsonLd, localPath, localTitle, offersFor, priceFromMinor, safeJsonLd, servedDistricts } from "@/lib/local-seo";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [catalog, { slug }] = await Promise.all([getCommerceCatalog(), params]);
  const service = catalog.services.find(s => s.slug === slug);
  if (!service) return { title: "Hizmet bulunamadı", robots: { index: false, follow: true } };
  const offers = offersFor(catalog.offers, service.id);
  return createPageMetadata({
    title: localTitle(service, null, priceFromMinor(offers)),
    description: localDescription(service, null, offers),
    path: localPath(service, null),
    keywords: [`${service.name} İstanbul`, `${service.name} fiyat`, `${service.name} fiyatları`],
  });
}

export default async function ServicePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ provider?: string; district?: string; variant?: string; rebook?: string; rescue?: string; slot?: string }> }) {
  const [catalog, { slug }, query] = await Promise.all([getCommerceCatalog(), params, searchParams]);
  const service = catalog.services.find(s => s.slug === slug);
  if (!service && catalog.unavailable) return <div className="commerce-page"><section className="commerce-panel"><h1>Hizmete şu anda ulaşılamıyor</h1><p role="alert" className="commerce-notice">Katalog bağlantısı kurulamadı. Hizmet, fiyat ve randevu bilgileri doğrulanana kadar satın alma kapalı.</p><Link className="commerce-button" href={`/services/${encodeURIComponent(slug)}`}>Yeniden Dene</Link><Link className="commerce-secondary" href="/services">Tüm Hizmetleri Gör</Link></section></div>;
  if (!service) notFound();
  // Acil durum anahtarı: satış kapatılırsa kapsam görünür kalır, satın alma butonu gösterilmez.
  if (!directPurchaseEnabled()) return <div className="commerce-page"><section className="commerce-panel"><p className="commerce-eyebrow">HİZMET KAPSAMI</p><h1>{service.name}</h1><p>{service.description}</p><h2>Neler dahil?</h2><p>{service.scope}</p>{service.exclusions && <><h2>Dahil olmayanlar</h2><p>{service.exclusions}</p></>}<p className="commerce-notice">{ONLINE_PURCHASE_CLOSED}</p><div className="prelaunch-actions"><Link className="commerce-secondary" href="/services">Hizmetleri Keşfet</Link></div></section></div>;
  const { user, supabase } = await getServerAuthContext();
  // FUWU Rescue: iptal eden / gelmeyen usta aynı listede yeniden önerilmez (yalnızca o siparişin müşterisi için okunur).
  const excludedProvider = query.rescue && isUuid(query.rescue) && user && supabase
    ? (await supabase.from("commerce_orders").select("provider_id").eq("id", query.rescue).eq("customer_id", user.id).maybeSingle()).data?.provider_id ?? null
    : null;
  const addresses = user && supabase ? await supabase.from("customer_addresses").select("id,label,district_id,address").eq("customer_id", user.id).limit(100) : null;
  const served = servedDistricts(catalog.offers, service.id, catalog.districts as { id: string; name: string; slug?: string | null }[]);
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(localJsonLd(service, null, offersFor(catalog.offers, service.id))) }} /><ServiceBooking service={service} offers={catalog.offers.filter(o => o.service_id === service.id && o.provider_id !== excludedProvider)} variants={catalog.variants.filter(v => v.service_id === service.id)} addons={catalog.addons.filter(a => a.service_id === service.id)} cardPaymentEnabled={cardCheckoutEnabled()} payAtDoorEnabled={await getPayAtDoorEnabled()} districts={catalog.districts} unavailable={catalog.unavailable} initialProvider={query.provider} initialDistrict={query.district} initialVariant={query.variant} initialRebook={query.rebook} initialSlot={query.slot} savedAddresses={addresses?.data ?? []} />{served.length > 0 && <nav className="commerce-page local-service" aria-label={`${service.name} ilçeler`}><section className="commerce-panel"><h2>{service.name} ilçelere göre</h2><ul className="local-service-links">{served.slice(0, 39).map(d => <li key={d.id}><Link href={localPath(service, d)}>{d.name} {service.name.toLocaleLowerCase("tr-TR")}</Link></li>)}</ul></section></nav>}</>;
}
