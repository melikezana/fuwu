import { featuredCategories, getCatalogNavigation, type CatalogCategory } from "@/lib/commerce/catalog-navigation";
import type { CatalogService, PublicOffer } from "@/lib/commerce/types";

export type AppRailService = {
  id: string;
  slug: string;
  name: string;
  categorySlug?: string;
  imageUrl?: string | null;
  priceMinor: number;
  fixedPrice: boolean;
  durationMinutes: number;
  diagnostic: boolean;
};

type RailCatalog = { services: CatalogService[]; offers: PublicOffer[]; categories: CatalogCategory[]; unavailable: boolean };

/** Satışa açık hizmetleri vitrin kartına çevirir: en düşük her şey dahil fiyat ve süre. */
export function railServices(catalog: RailCatalog, limit = 8): AppRailService[] {
  if (catalog.unavailable) return [];
  const priority = featuredCategories(getCatalogNavigation(catalog), 99).map(item => item.slug);
  const rank = (slug?: string) => (slug && priority.includes(slug) ? priority.indexOf(slug) : priority.length);
  return catalog.services
    .filter(service => service.is_active)
    .flatMap((service): AppRailService[] => {
      const offers = catalog.offers.filter(offer => offer.service_id === service.id);
      if (!offers.length) return [];
      const prices = offers.map(offer => offer.customer_price_minor ?? offer.price_minor);
      const priceMinor = Math.min(...prices);
      const categorySlug = catalog.categories.find(category => category.id === service.category_id)?.slug;
      return [{
        id: service.id,
        slug: service.slug,
        name: service.name,
        categorySlug,
        imageUrl: service.image_url,
        priceMinor,
        fixedPrice: prices.every(price => price === priceMinor),
        durationMinutes: Math.min(...offers.map(offer => offer.duration_minutes)),
        diagnostic: service.pricing_type === "DIAGNOSTIC_SERVICE",
      }];
    })
    .sort((a, b) => rank(a.categorySlug) - rank(b.categorySlug) || a.name.localeCompare(b.name, "tr"))
    .slice(0, limit);
}
