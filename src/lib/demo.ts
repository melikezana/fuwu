import type { Addon, Category, District, Offer, Service, Slot } from "./types";
import { addDays } from "./format";

// Supabase bağlı değilken uygulamanın gezilebilmesi için ÖRNEK katalog. Fiyatlar ve ustalar gerçek değildir.
const id = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;

export const demoCategories: Category[] = [
  { id: id(1), name: "Tesisat", slug: "tesisat", sort_order: 1 },
  { id: id(2), name: "Elektrik", slug: "elektrik-hizmeti", sort_order: 2 },
  { id: id(3), name: "Temizlik", slug: "temizlik", sort_order: 3 },
  { id: id(4), name: "Boya Badana", slug: "boya-badana", sort_order: 4 },
  { id: id(5), name: "Mobilya Montaj", slug: "mobilya-montaj", sort_order: 5 },
  { id: id(6), name: "Klima & Beyaz Eşya", slug: "klima-beyaz-esya", sort_order: 6 },
  { id: id(7), name: "Çilingir", slug: "cilingir", sort_order: 7 },
  { id: id(8), name: "Nakliye", slug: "nakliye-yardimi", sort_order: 8 },
];

type Row = [n: number, cat: number, slug: string, name: string, desc: string, priceTl: number, minutes: number];
const rows: Row[] = [
  [101, 1, "musluk-batarya-degisimi", "Musluk / batarya değişimi", "Eskisini sök, yenisini tak", 750, 45],
  [102, 1, "su-kacagi-tespiti", "Su kaçağı tespiti", "Cihazla, kırmadan tespit", 1500, 90],
  [103, 1, "tikaniklik-acma", "Tıkanıklık açma", "Lavabo, gider, banyo", 900, 60],
  [104, 1, "klozet-tamiri", "Klozet / rezervuar tamiri", "İç takım değişimi dahil", 850, 60],
  [105, 1, "sifon-degisimi", "Sifon değişimi", "Lavabo ya da evye", 650, 30],
  [201, 2, "priz-anahtar", "Priz / anahtar değişimi", "Adet başı, montaj dahil", 450, 30],
  [202, 2, "avize-montaji", "Avize montajı", "Tavana montaj ve bağlantı", 700, 45],
  [203, 2, "sigorta-ariza", "Sigorta arızası", "Arıza tespiti ve onarım", 950, 60],
  [301, 3, "ev-temizligi", "Ev temizliği", "3+1'e kadar, 4 saat", 1800, 240],
  [302, 3, "tasinma-temizligi", "Taşınma sonrası temizlik", "Boş ev, detaylı", 2800, 360],
  [401, 4, "oda-boyama", "Oda boyama", "Tek oda, tavan dahil", 3500, 300],
  [501, 5, "dolap-montaji", "Dolap montajı", "Gardırop ya da mutfak dolabı", 1200, 120],
  [502, 5, "tv-duvar-montaji", "TV duvar montajı", "Askı aparatıyla", 650, 45],
  [601, 6, "klima-bakimi", "Klima bakımı", "Filtre ve iç ünite temizliği", 1100, 60],
  [701, 7, "kapi-acma", "Kapı açma", "Hasarsız açma", 800, 30],
  [801, 8, "ev-esyasi-tasima", "Parça eşya taşıma", "Aynı ilçe içinde, 2 kişi", 2500, 180],
];

export const demoServices: Service[] = rows.map(([n, cat, slug, name, desc]) => ({
  id: id(n), category_id: id(cat), slug, name, description: desc,
  scope: `${name}: işçilik, montaj ve çalışma alanının temizliği.`,
  exclusions: "Malzeme bedeli, ayrıca seçilmedikçe dahil değildir.",
  pricing_type: "FIXED_PRICE",
}));

export const demoOffers: Offer[] = rows.map(([n, , , , , priceTl, minutes]) => ({
  id: id(n + 5000), provider_id: id(9001), service_id: id(n), variant_id: null,
  price_minor: priceTl * 100, customer_price_minor: priceTl * 100, duration_minutes: minutes,
  district_ids: [], card_payment: true, variant_name: null, provider_name: "Örnek Usta", profile_image_url: null,
}));

export const demoAddons: Addon[] = [
  { id: id(1001), service_id: id(101), slug: "ek-musluk", name: "Ek musluk", description: "Aynı ziyarette, adet başı", price_minor: 45000, max_quantity: 5, sort_order: 1 },
  { id: id(1002), service_id: id(101), slug: "musluk-temini", name: "Musluğu FUWU getirsin", description: "Standart batarya, faturalı", price_minor: 115000, max_quantity: 1, sort_order: 2 },
  { id: id(1003), service_id: id(101), slug: "sifon", name: "Sifon değişimi", description: "Aynı ziyarette", price_minor: 35000, max_quantity: 1, sort_order: 3 },
  { id: id(1004), service_id: id(301), slug: "utu", name: "Ütü", description: "1 saat ek süre", price_minor: 40000, max_quantity: 3, sort_order: 1 },
  { id: id(1005), service_id: id(301), slug: "cam", name: "Cam silme", description: "İç ve dış", price_minor: 50000, max_quantity: 1, sort_order: 2 },
];

export const demoDistricts: District[] = ["Ataşehir", "Bakırköy", "Beşiktaş", "Beyoğlu", "Kadıköy", "Maltepe", "Sarıyer", "Şişli", "Üsküdar"].map(
  (name, i) => ({ id: id(7000 + i), name }),
);

/** Demo saatleri: 09:00'dan 21:00'e iki saatlik aralıklar; bazıları dolu görünür. */
export function demoSlots(day: string, durationMinutes: number): Slot[] {
  const hours = [9, 11, 13, 15, 17, 19];
  const seed = Number(day.slice(8, 10));
  const now = Date.now();
  return hours
    .filter((h, i) => (seed + i) % 4 !== 0)
    .map((h) => {
      const start = new Date(`${day}T${String(h).padStart(2, "0")}:00:00+03:00`);
      return { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + Math.max(durationMinutes, 60) * 60000).toISOString() };
    })
    .filter((s) => Date.parse(s.starts_at) > now + 60 * 60000);
}

export const demoWeek = (today: string) => Array.from({ length: 7 }, (_, i) => addDays(today, i));
