// Ana sayfa kategori kutucukları için gerçekçi nesne görselleri (şeffaf arka planlı WebP).
// Getir / Uber / Urban Company kalıbı: kişi değil, hizmeti anlatan tek bir nesne grubu;
// küçük boyutta da okunur, her kutucukta aynı ışık, açı ve FUWU turuncusu vurgu.
// Kaynak ve üretim kaydı: docs/service-photo-licenses.md (30 Kasım 2026).
const art = {
  tesisat: "/images/categories/tesisat.webp",
  elektrik: "/images/categories/elektrik.webp",
  temizlik: "/images/categories/temizlik.webp",
  boya: "/images/categories/boya.webp",
  montaj: "/images/categories/montaj.webp",
  klima: "/images/categories/klima.webp",
  hali: "/images/categories/hali.webp",
  cilingir: "/images/categories/cilingir.webp",
  nakliye: "/images/categories/nakliye.webp",
  bahce: "/images/categories/bahce.webp",
  havuz: "/images/categories/havuz.webp",
  tadilat: "/images/categories/tadilat.webp",
} as const;

// Yalnızca birebir slug eşleşmesi: bilinmeyen kategori başka bir hizmetin görselini almaz, ikona düşer.
const bySlug: Record<string, keyof typeof art> = {
  tesisat: "tesisat", "su-tesisati": "tesisat",
  "elektrik-hizmeti": "elektrik", elektrik: "elektrik",
  temizlik: "temizlik", "ev-temizligi": "temizlik",
  "boya-badana": "boya",
  "mobilya-montaj": "montaj",
  "klima-beyaz-esya": "klima", klima: "klima", "beyaz-esya": "klima",
  "hali-yikama": "hali",
  cilingir: "cilingir",
  "nakliye-yardimi": "nakliye", nakliye: "nakliye",
  "bahce-bakimi": "bahce", "havuz-bahce-bakimi": "bahce",
  "havuz-bakimi": "havuz",
  "ev-tadilati": "tadilat", tadilat: "tadilat", tamirat: "tadilat",
};

export function getCategoryArt(slug: string): string | null {
  const key = bySlug[slug];
  return key ? art[key] : null;
}
