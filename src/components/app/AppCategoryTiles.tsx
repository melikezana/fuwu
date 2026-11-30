"use client";

import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { ServiceIcon } from "@/components/home/ServiceIcon";
import { useDistrictPreference, withDistrict } from "@/lib/app/district-preference";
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

export function AppCategoryTiles({ items, total, districts }: { items: AppCategoryTile[]; total: number; districts: string[] }) {
  const [district] = useDistrictPreference(districts);
  if (!items.length) return null;
  return (
    <section aria-labelledby="app-categories-title" className="app-section">
      <div className="app-section-head">
        <h2 id="app-categories-title">Kategoriler</h2>
        <Link href={withDistrict(appRoutes.catalog, district)}>Tümü</Link>
      </div>
      <ul className="app-tiles">
        {items.map((item, index) => (
          <li key={item.slug} style={{ ["--i" as string]: index }}>
            <Link className="app-tile" href={withDistrict(item.href, district)} prefetch={false}>
              <span className="app-tile-icon"><ServiceIcon className="size-7" name={item.iconName} /></span>
              {/* Ekranda kısa ad; ekran okuyucu tam kategori adını da duyar (görünen metin adın başında kalır). */}
              <span className="app-tile-label">{shortLabels[item.slug] ?? item.title}</span>
              {shortLabels[item.slug] && shortLabels[item.slug] !== item.title ? <span className="sr-only"> ({item.title})</span> : null}
            </Link>
          </li>
        ))}
        {total > items.length ? (
          <li style={{ ["--i" as string]: items.length }}>
            <Link className="app-tile" href={withDistrict(appRoutes.catalog, district)}>
              <span className="app-tile-icon is-more"><LayoutGrid aria-hidden size={26} /></span>
              <span className="app-tile-label">Tümü</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
