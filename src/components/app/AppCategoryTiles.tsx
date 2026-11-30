"use client";

import Image from "next/image";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { ServiceIcon } from "@/components/home/ServiceIcon";
import { useDistrictPreference, withDistrict } from "@/lib/app/district-preference";
import { getCategoryArt } from "@/lib/category-art";
import { appRoutes } from "@/lib/constants/navigation";
import type { ServiceIconName } from "@/lib/constants/services";

export type AppCategoryTile = { slug: string; title: string; iconName: ServiceIconName; href: string };

// Kutucukta tek kelime: uygulama ızgarasında uzun adlar satır kırar.
const shortLabels: Record<string, string> = {
  "elektrik-hizmeti": "Elektrik",
  temizlik: "Temizlik",
  "klima-beyaz-esya": "Klima",
  "mobilya-montaj": "Montaj",
  "boya-badana": "Boya",
  "hali-yikama": "Halı",
  "nakliye-yardimi": "Nakliye",
  "bahce-bakimi": "Bahçe",
  "havuz-bakimi": "Havuz",
  "havuz-bahce-bakimi": "Bahçe",
  "ev-tadilati": "Tadilat",
};

export function AppCategoryTiles({ items, total, districts, moreSlugs = [] }: { items: AppCategoryTile[]; total: number; districts: string[]; moreSlugs?: string[] }) {
  const [district] = useDistrictPreference(districts);
  if (!items.length) return null;
  // "Tümü" kutucuğu, telefon klasörü gibi ızgarada görünmeyen kategorilerin minik önizlemesini taşır.
  const moreArt = moreSlugs.map(getCategoryArt).filter((src): src is string => Boolean(src)).slice(0, 4);
  return (
    <section aria-labelledby="app-categories-title" className="app-section">
      <div className="app-section-head">
        <h2 id="app-categories-title">Kategoriler</h2>
        <Link href={withDistrict(appRoutes.catalog, district)}>Tümü</Link>
      </div>
      <ul className="app-tiles">
        {items.map((item, index) => {
          const art = getCategoryArt(item.slug);
          return (
            <li key={item.slug} style={{ ["--i" as string]: index }}>
              <Link className="app-tile" href={withDistrict(item.href, district)} prefetch={false}>
                {/* Görsel dekoratif: kategori adı hemen altındaki etikette okunur. Görseli olmayan kategori ikona düşer. */}
                <span className={art ? "app-tile-icon has-art" : "app-tile-icon"}>
                  {art ? <Image alt="" className="app-tile-art" draggable={false} height={168} loading="eager" sizes="(min-width: 768px) 84px, 68px" src={art} width={168} /> : <ServiceIcon className="size-7" name={item.iconName} />}
                </span>
                {/* Ekranda kısa ad; ekran okuyucu tam kategori adını da duyar (görünen metin adın başında kalır). */}
                <span className="app-tile-label">{shortLabels[item.slug] ?? item.title}</span>
                {shortLabels[item.slug] && shortLabels[item.slug] !== item.title ? <span className="sr-only"> ({item.title})</span> : null}
              </Link>
            </li>
          );
        })}
        {total > items.length ? (
          <li style={{ ["--i" as string]: items.length }}>
            <Link className="app-tile" href={withDistrict(appRoutes.catalog, district)}>
              {moreArt.length === 4 ? (
                <span className="app-tile-icon is-more is-folder">
                  {moreArt.map(src => <span className="app-tile-mini" key={src}><Image alt="" draggable={false} height={64} loading="eager" sizes="28px" src={src} width={64} /></span>)}
                </span>
              ) : (
                <span className="app-tile-icon is-more"><LayoutGrid aria-hidden size={26} /></span>
              )}
              <span className="app-tile-label">Tümü</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
