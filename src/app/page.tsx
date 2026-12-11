import { safeJsonLd } from "@/lib/local-seo";
import type { Metadata } from "next";
import { AppHome } from "@/components/app/AppHome";
import { createPageMetadata, seoConfig } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPageMetadata({
  title: seoConfig.defaultTitle,
  description: seoConfig.defaultDescription,
  path: "/",
  keywords: [
    "İstanbul tesisatçı",
    "İstanbul elektrikçi",
    "ev temizliği",
    "FUWU Hizmet",
  ],
});

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${seoConfig.siteUrl}/#organization`, name: seoConfig.brandName, url: seoConfig.siteUrl, logo: `${seoConfig.siteUrl}/icons/fuwu-logo-512.png`, areaServed: { "@type": "City", name: "İstanbul" }, sameAs: ["https://instagram.com/fuwuapp"] },
    { "@type": "WebSite", "@id": `${seoConfig.siteUrl}/#website`, name: seoConfig.siteName, url: seoConfig.siteUrl, inLanguage: "tr-TR", publisher: { "@id": `${seoConfig.siteUrl}/#organization` } },
  ],
};

export default function Home() {
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationJsonLd) }} /><AppHome /></>;
}
