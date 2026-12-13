import { Suspense } from "react";
import { AppCategoryTiles } from "@/components/app/AppCategoryTiles";
import { FuwiEntry } from "@/components/fuwi/FuwiEntry";
import { AppProviderRail } from "@/components/app/AppProviderRail";
import { AppHowItWorks } from "@/components/app/AppHomeSections";
import { AppServiceRail } from "@/components/app/AppServiceRail";
import { railServices } from "@/lib/app/rail-services";
import { featuredCategories, getCatalogNavigation } from "@/lib/commerce/catalog-navigation";
import { getCommerceCatalog } from "@/services/commerce";
import { getPublicDiscovery } from "@/services/commerce/discovery";
import { getProviderDirectory } from "@/services/providers";
import type { Provider } from "@/types/provider";

type Catalog = Awaited<ReturnType<typeof getCommerceCatalog>>;

function trustScore(provider: Provider) {
  return Number(Boolean(provider.isVerified)) + Number(Boolean(provider.identityVerified)) + Number(Boolean(provider.phoneVerified));
}

export async function AppHome() {
  const directory = getProviderDirectory();
  const catalog = getCommerceCatalog();
  const discovery = await getPublicDiscovery();
  const categories = getCatalogNavigation({ ...discovery, services: [], offers: [] });
  const ordered = featuredCategories(categories, categories.length);
  const tiles = (ordered.length > 8 ? ordered.slice(0, 7) : ordered).map(({ slug, title, iconName, href }) => ({ slug, title, iconName, href }));
  const districts = discovery.districts.map(district => district.name);

  return (
    <div className="app-home">
      {/* İlk ekran yalnızca Fuwi: yaz ya da söyle, en iyi usta ve en yakın saat tek kartta gelsin. */}
      <FuwiEntry districts={discovery.districts} categories={discovery.categories.filter(category => category.is_visible !== false).map(({ id, name }) => ({ id, name }))} />
      <div className="app-body">
        <AppCategoryTiles districts={districts} items={tiles} moreSlugs={ordered.slice(tiles.length).map(category => category.slug)} total={ordered.length} />
        {discovery.unavailable ? <p className="app-notice" role="status">Hizmet bilgileri şu anda yüklenemedi. Biraz sonra yeniden dene.</p> : null}
        <Suspense fallback={<RailSkeleton />}>
          <HomeServices catalogPromise={catalog} districts={districts} />
        </Suspense>
        <Suspense fallback={null}>
          <HomeProviders directoryPromise={directory} />
        </Suspense>
        <AppHowItWorks />
      </div>
    </div>
  );
}

function RailSkeleton({ narrow = false }: { narrow?: boolean }) {
  return (
    <section aria-busy="true" aria-label="Yükleniyor" className="app-section">
      <div className="app-section-head"><span className="app-skeleton is-title" /></div>
      <div className="app-rail" aria-hidden>
        {[0, 1, 2].map(key => <span className={`app-rail-item app-skeleton ${narrow ? "is-narrow is-avatar" : "is-card"}`} key={key} />)}
      </div>
    </section>
  );
}

async function HomeServices({ catalogPromise, districts }: { catalogPromise: Promise<Catalog>; districts: string[] }) {
  const catalog = await catalogPromise;
  return <AppServiceRail districts={districts} services={railServices(catalog)} />;
}

async function HomeProviders({ directoryPromise }: { directoryPromise: ReturnType<typeof getProviderDirectory> }) {
  const { allProviders } = await directoryPromise;
  const providers = allProviders
    .filter(provider => provider.source === "supabase")
    .sort((a, b) => trustScore(b) - trustScore(a) || b.rating - a.rating || b.reviewCount - a.reviewCount)
    .slice(0, 8);
  // Ana sayfa sade kalır: yalnızca yayımlı gerçek ustalar gösterilir (örnek profiller Ustalar sayfasında).
  return providers.length ? <AppProviderRail providers={providers} /> : null;
}
