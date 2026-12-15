import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Star } from "lucide-react";
import { cache } from "react";
import { getCommerceCatalog as readCatalog } from "@/services/commerce";

// Meta veri ve sayfa aynı istekte kataloğu bir kez okur.
const getCommerceCatalog = cache(() => readCatalog());
import { createPageMetadata } from "@/lib/seo";
import { formatTl, localDescription, localFaq, localJsonLd, localPath, localTitle, locative, offersFor, priceFromMinor, providerCount, safeJsonLd, servedDistricts } from "@/lib/local-seo";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; district: string }> };

async function load(params: Props["params"]) {
  const [catalog, { slug, district: districtSlug }] = await Promise.all([getCommerceCatalog(), params]);
  const service = catalog.services.find(s => s.slug === slug) ?? null;
  const district = (catalog.districts as { id: string; name: string; slug?: string | null }[]).find(d => d.slug === districtSlug) ?? null;
  const offers = service && district ? offersFor(catalog.offers, service.id, district.id) : [];
  return { catalog, service, district, offers };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { catalog, service, district, offers } = await load(params);
  // Katalog geçici olarak okunamıyorsa sayfa 404 yapılmaz (dizinden düşmesin); yalnızca dizine kapatılır.
  if (catalog.unavailable) return { title: "Hizmete şu anda ulaşılamıyor", robots: { index: false, follow: true } };
  if (!service || !district) notFound();
  // Yalnızca gerçekten satın alınabilen ilçe sayfaları dizine girer.
  return createPageMetadata({
    title: localTitle(service, district, priceFromMinor(offers)),
    description: localDescription(service, district, offers),
    path: localPath(service, district),
    keywords: [`${district.name} ${service.name}`, `${district.name} ${service.name} fiyat`, `${service.name} İstanbul`],
    noIndex: offers.length === 0,
  });
}

export default async function LocalServicePage({ params }: Props) {
  const { catalog, service, district, offers } = await load(params);
  if (catalog.unavailable && (!service || !district)) return <div className="commerce-page"><section className="commerce-panel"><h1>Hizmete şu anda ulaşılamıyor</h1><p role="alert" className="commerce-notice">Katalog bağlantısı kurulamadı. Biraz sonra yeniden dene.</p><Link className="commerce-button" href="/services">Hizmetlere dön</Link></section></div>;
  if (!service || !district) notFound();
  const price = priceFromMinor(offers);
  const count = providerCount(offers);
  const bookHref = `/services/${service.slug}?district=${encodeURIComponent(district.id)}`;
  const top = [...offers].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.review_count - a.review_count).filter((offer, index, list) => list.findIndex(o => o.provider_id === offer.provider_id) === index).slice(0, 3);
  const served = servedDistricts(catalog.offers, service.id, catalog.districts as { id: string; name: string; slug?: string | null }[]).filter(d => d.id !== district.id);
  const faq = localFaq(service, district, offers);
  return (
    <div className="commerce-page local-service">
      {/* JSON-LD: sunucuda üretilen katalog verisi; safeJsonLd < > & ve satır ayırıcıları kaçırır (script kapanışı/HTML enjeksiyonu yok). */}
      {/* nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(localJsonLd(service, district, offers)) }} />
      <nav aria-label="Konum" className="commerce-help"><Link href="/services">Hizmetler</Link> › <Link href={`/services/${service.slug}`}>{service.name}</Link> › {district.name}</nav>
      <header className="commerce-page-header">
        <p className="commerce-eyebrow">{district.name.toLocaleUpperCase("tr-TR")} · İSTANBUL</p>
        <h1>{district.name} {service.name.toLocaleLowerCase("tr-TR")}</h1>
        <p>{service.description}</p>
        <div className="local-service-facts">
          {price ? <span>{formatTl(price)} TL&apos;den başlayan net fiyat</span> : <span>Net fiyat, sürpriz ücret yok</span>}
          {count > 0 && <span>{locative(district.name)} {count} onaylı usta</span>}
          <span>Online randevu</span>
        </div>
        {offers.length > 0
          ? <Link className="commerce-button" href={bookHref}>{district.name} için saat seç</Link>
          : <><p className="commerce-notice" role="status">{locative(district.name)} bu hizmet için ustalarımız katılıyor. Açıldığında haber almak için tercihlerini kaydet.</p><div className="fusion-actions"><Link className="commerce-button" href="/waitlist">Açılınca haber ver</Link><Link className="commerce-secondary" href={`/services/${service.slug}`}>Diğer ilçelere bak</Link></div></>}
      </header>

      {top.length > 0 && (
        <section className="commerce-panel" aria-labelledby="local-pros">
          <h2 id="local-pros">{locative(district.name)} bu işi yapan ustalar</h2>
          <ul className="local-service-pros">
            {top.map(offer => (
              <li key={offer.provider_id}>
                <Link href={`/services/${service.slug}?district=${encodeURIComponent(district.id)}&provider=${encodeURIComponent(offer.provider_id)}`}>
                  <strong>{offer.provider_name}</strong>
                  <span>{offer.rating ? <><Star size={14} aria-hidden /> {offer.rating.toFixed(1)} ({offer.review_count})</> : "Yeni usta"} · {formatTl(offer.customer_price_minor ?? offer.price_minor)} TL</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="commerce-panel" aria-labelledby="local-scope">
        <h2 id="local-scope">Neler dahil?</h2>
        <p>{service.scope}</p>
        {service.exclusions && <><h3>Dahil olmayanlar</h3><p>{service.exclusions}</p></>}
      </section>

      <section className="commerce-panel" aria-labelledby="local-faq">
        <h2 id="local-faq">Sık sorulanlar</h2>
        {faq.map(item => <details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}
      </section>

      {served.length > 0 && (
        <section className="commerce-panel" aria-labelledby="local-nearby">
          <h2 id="local-nearby">{service.name} başka ilçelerde</h2>
          <ul className="local-service-links">{served.slice(0, 24).map(d => <li key={d.id}><Link href={localPath(service, d)}>{d.name} {service.name.toLocaleLowerCase("tr-TR")}</Link></li>)}</ul>
        </section>
      )}
    </div>
  );
}
