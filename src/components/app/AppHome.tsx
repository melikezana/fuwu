import Image from "next/image";
import { Suspense } from "react";
import { AppCategoryTiles } from "@/components/app/AppCategoryTiles";
import { AppHomeTop } from "@/components/app/AppHomeTop";
import { AppFuwiCard, AppGuide, AppPromos, AppTrustStrip } from "@/components/app/AppHomeSections";
import { AppProviderRail } from "@/components/app/AppProviderRail";
import { DemoProviderRail } from "@/components/demo/DemoProviderRail";
import { AppServiceRail } from "@/components/app/AppServiceRail";
import { railServices } from "@/lib/app/rail-services";
import { featuredCategories, getCatalogNavigation } from "@/lib/commerce/catalog-navigation";
import { servicePhotos } from "@/lib/service-photos";
import { getCommerceCatalog } from "@/services/commerce";
import { getPublicDiscovery } from "@/services/commerce/discovery";
import { getProviderDirectory } from "@/services/providers";
import type { Provider } from "@/types/provider";

type Catalog = Awaited<ReturnType<typeof getCommerceCatalog>>;

const heroPhotos = ["plumbing", "cleaning", "electrical", "painting"] as const;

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
      <div className="app-hero">
        <AppHomeTop districts={districts} suggestions={categories.map(category => category.title)} />
        <figure aria-hidden className="app-hero-photos">
          {heroPhotos.map((id, index) => {
            const photo = servicePhotos[id];
            return (
              <span className="app-hero-photo" key={id}>
                <Image alt="" fill loading={index === 0 ? "eager" : "lazy"} sizes="(max-width: 1023px) 1px, 240px" src={photo.src} style={{ objectFit: "cover", objectPosition: photo.position }} />
              </span>
            );
          })}
        </figure>
      </div>
      <div className="app-body">
        <AppCategoryTiles districts={districts} items={tiles} moreSlugs={ordered.slice(tiles.length).map(category => category.slug)} total={ordered.length} />
        {discovery.unavailable ? <p className="app-notice" role="status">Hizmet bilgileri şu anda yüklenemedi. Biraz sonra yeniden dene.</p> : null}
        <AppGuide />
        <Suspense fallback={<RailSkeleton />}>
          <HomeServices catalogPromise={catalog} districts={districts} />
        </Suspense>
        <AppPromos />
        <AppFuwiCard />
        <Suspense fallback={<RailSkeleton narrow />}>
          <HomeProviders directoryPromise={directory} />
        </Suspense>
        <AppTrustStrip />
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
  if (providers.length) return <AppProviderRail providers={providers} />;
  // Yayımlı gerçek usta yokken açıkça etiketlenmiş örnek profiller gösterilir.
  return <DemoProviderRail />;
}
