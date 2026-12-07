// require() bir görsel için Metro varlık numarası döndürür.
type ImageAsset = number;

const photos = {
  tesisat: require("../../assets/images/services/plumbing-work.webp"),
  elektrik: require("../../assets/images/services/electrical.webp"),
  temizlik: require("../../assets/images/services/cleaning.webp"),
  boya: require("../../assets/images/services/painting.webp"),
  montaj: require("../../assets/images/services/furniture.webp"),
  klima: require("../../assets/images/services/climate.webp"),
  hali: require("../../assets/images/services/carpet.webp"),
  cilingir: require("../../assets/images/services/locksmith.webp"),
  nakliye: require("../../assets/images/services/moving.webp"),
  bahce: require("../../assets/images/services/garden.webp"),
  havuz: require("../../assets/images/services/pool.webp"),
  tadilat: require("../../assets/images/services/renovation.webp"),
} as const;

type ArtKey = keyof typeof photos;

const bySlug: Record<string, ArtKey> = {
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

export function categoryPhoto(slug: string | undefined): ImageAsset {
  const key = slug ? bySlug[slug] : undefined;
  return key ? photos[key] : photos.tadilat;
}

export const sampleProviderPhoto: ImageAsset = require("../../assets/images/services/tesisat-portrait.webp");
