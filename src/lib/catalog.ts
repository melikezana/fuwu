import { supabase } from "./supabase";
import { customerPrice } from "./format";
import { demoAddons, demoCategories, demoDistricts, demoOffers, demoServices } from "./demo";
import type { Addon, Category, District, Offer, Service, Variant } from "./types";

export type Catalog = {
  categories: Category[];
  services: Service[];
  variants: Variant[];
  districts: District[];
  offers: Offer[];
  addons: Addon[];
  demo: boolean;
};

// Test ve tohum usta profilleri vitrinde gösterilmez (web: src/lib/providers/provenance.ts).
const TEST_PROVIDERS = new Set([
  ...Array.from({ length: 13 }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`),
  "4d0d8f4a-692e-4792-9fa6-5877ba76c55f",
  "78bc496a-7f93-43fb-8748-33b5d6cde252",
  "8a0fd4ad-4b34-4089-8737-3cebc64e4295",
  "ec711057-c9a3-4a03-9737-4f560e3c39cb",
]);

const trName = (a: { name?: string | null }, b: { name?: string | null }) => (a.name ?? "").localeCompare(b.name ?? "", "tr", { sensitivity: "base" });
const sortCategories = (rows: Category[]) =>
  [...rows].sort((a, b) => {
    const o = (c: Category) => (typeof c.sort_order === "number" && c.sort_order > 0 ? c.sort_order : Number.MAX_SAFE_INTEGER);
    return o(a) - o(b) || trName(a, b);
  });

export const demoCatalog: Catalog = {
  categories: demoCategories, services: demoServices, variants: [], districts: demoDistricts,
  offers: demoOffers, addons: demoAddons, demo: true,
};

/** Web'deki getCommerceCatalog ile aynı kurallar: yalnızca görünür kategoriler ve yayımlı gerçek ustalar. */
export async function loadCatalog(): Promise<Catalog> {
  if (!supabase) return demoCatalog;
  const db = supabase;
  const [categories, services, variants, districts, offers, publication, addons, fees] = await Promise.all([
    db.from("service_categories").select("*").eq("is_active", true).limit(500),
    db.from("service_catalog").select("*").eq("is_active", true).order("name"),
    db.from("service_variants").select("id,service_id,name").eq("is_active", true),
    db.from("districts").select("id,name").eq("is_active", true).order("name"),
    db.rpc("commerce_offers", {}),
    db.rpc("provider_publication_gate", {}),
    db.from("service_addons").select("id,service_id,slug,name,description,price_minor,max_quantity,sort_order").eq("is_active", true).order("sort_order").limit(1000),
    db.rpc("commerce_public_fee_rates", {}),
  ]);
  if (categories.error || services.error || districts.error) throw new Error("catalog_unavailable");

  const visibleCategories = sortCategories((categories.data as Category[]).filter((c) => c.is_visible !== false));
  const visibleServices = (services.data as Service[]).filter((s) => visibleCategories.some((c) => c.id === s.category_id));
  const approved = new Set(
    Array.isArray(publication.data)
      ? (publication.data as { id: string; record_kind?: string }[])
          .filter((p) => p.record_kind === "real" && !TEST_PROVIDERS.has(p.id.toLowerCase()))
          .map((p) => p.id)
      : [],
  );
  const feeData = fees.error ? null : (fees.data as { default_customer_fee_bps?: number; categories?: { id: string; customer_fee_bps: number | null }[] } | null);
  const feeFor = (categoryId?: string) => {
    const category = visibleCategories.find((c) => c.id === categoryId);
    if (typeof category?.customer_fee_bps === "number") return category.customer_fee_bps;
    const override = feeData?.categories?.find((c) => c.id === categoryId)?.customer_fee_bps;
    return typeof override === "number" ? override : feeData?.default_customer_fee_bps ?? 0;
  };
  const liveOffers = offers.error || publication.error ? [] : ((offers.data ?? []) as Offer[]);

  return {
    categories: visibleCategories,
    services: visibleServices,
    variants: (variants.data ?? []) as Variant[],
    districts: [...((districts.data ?? []) as District[])].sort(trName),
    offers: liveOffers
      .filter((o) => approved.has(o.provider_id))
      .map((o) => {
        const categoryId = visibleServices.find((s) => s.id === o.service_id)?.category_id;
        return { ...o, customer_price_minor: customerPrice(o.price_minor, feeFor(categoryId)) };
      }),
    addons: addons.error ? [] : ((addons.data ?? []) as Addon[]).filter((a) => visibleServices.some((s) => s.id === a.service_id)),
    demo: false,
  };
}

/** Bir hizmetin müşteriye görünen başlangıç fiyatı (en uygun paket). */
export function startingPrice(catalog: Catalog, serviceId: string): number | null {
  const prices = catalog.offers.filter((o) => o.service_id === serviceId).map((o) => o.customer_price_minor);
  return prices.length ? Math.min(...prices) : null;
}

export function shortestDuration(catalog: Catalog, serviceId: string): number | null {
  const d = catalog.offers.filter((o) => o.service_id === serviceId).map((o) => o.duration_minutes);
  return d.length ? Math.min(...d) : null;
}

const fold = (s: string) => s.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");

export function searchServices(catalog: Catalog, query: string): Service[] {
  const q = fold(query.trim());
  if (!q) return [];
  return catalog.services.filter((s) => {
    const cat = catalog.categories.find((c) => c.id === s.category_id)?.name ?? "";
    return fold(`${s.name} ${s.description} ${cat}`).includes(q);
  });
}
