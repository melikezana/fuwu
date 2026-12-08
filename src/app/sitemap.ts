import type { MetadataRoute } from "next";
import { appRoutes } from "@/lib/constants/navigation";
import { services } from "@/lib/constants/services";
import { createAbsoluteUrl } from "@/lib/seo";
import { getProviderDirectory } from "@/services/providers";
import { getCommerceCatalog } from "@/services/commerce";
import { localPath, servedDistricts } from "@/lib/local-seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const providerDirectory = await getProviderDirectory();
  const staticRoutes = [
    { path: appRoutes.home, priority: 1 },
    { path: appRoutes.providers, priority: 0.95 },
    { path: appRoutes.services, priority: 0.9 },
    { path: appRoutes.about, priority: 0.5 },
    { path: appRoutes.contact, priority: 0.5 },
    { path: appRoutes.faq, priority: 0.5 },
    { path: appRoutes.providerApplication, priority: 0.65 },
    { path: appRoutes.trustCenter, priority: 0.6 },
    { path: appRoutes.kvkk, priority: 0.4 },
    { path: appRoutes.privacy, priority: 0.4 },
    { path: appRoutes.terms, priority: 0.4 },
    { path: appRoutes.preInformation, priority: 0.3 },
    { path: appRoutes.distanceContract, priority: 0.3 },
    { path: appRoutes.cookies, priority: 0.4 },
  ];

  const staticEntries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: createAbsoluteUrl(route.path),
    lastModified,
    changeFrequency: "weekly",
    priority: route.priority,
  }));
  const categoryEntries: MetadataRoute.Sitemap = services.map((service) => ({
    url: createAbsoluteUrl(service.href),
    lastModified,
    changeFrequency: "weekly",
    priority: 0.85,
  }));
  const providerEntries: MetadataRoute.Sitemap = providerDirectory.allProviders.map((provider) => ({
    url: createAbsoluteUrl(`${appRoutes.providers}/${provider.id}`),
    lastModified,
    changeFrequency: "weekly",
    priority: provider.featured ? 0.8 : 0.7,
  }));

  // Satın alınabilir hizmet sayfaları ve yalnızca gerçek teklifi olan ilçe sayfaları (boş sayfa dizine girmez).
  const catalog = await getCommerceCatalog();
  const districts = catalog.districts as { id: string; name: string; slug?: string | null }[];
  const serviceEntries: MetadataRoute.Sitemap = catalog.services.flatMap((service) => [
    { url: createAbsoluteUrl(localPath(service, null)), lastModified, changeFrequency: "daily" as const, priority: 0.85 },
    ...servedDistricts(catalog.offers, service.id, districts).map((district) => ({ url: createAbsoluteUrl(localPath(service, district)), lastModified, changeFrequency: "daily" as const, priority: 0.8 })),
  ]);
  const seen = new Set<string>();
  return [...staticEntries, ...categoryEntries, ...serviceEntries, ...providerEntries].filter((entry) => (seen.has(entry.url) ? false : (seen.add(entry.url), true)));
}
