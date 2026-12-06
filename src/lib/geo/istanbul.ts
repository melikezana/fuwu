// İstanbul ilçeleri için yaklaşık merkez noktaları ve konum yardımcıları.
// Kullanım: GPS'ten ilçe tahmini (adres çözümlemesi yoksa), usta çalışma noktası yoksa ilçe merkezinden yaklaşık uzaklık.
// Merkezler ilçenin yoğun yerleşim bölgesine yakındır; sınırda yanlış ilçe çıkabileceği için arayüz her zaman
// "Kadıköy'de misin? Değiştir" diye onaylatır. Anahtar: veritabanındaki ilçe slug'ı.

export type GeoPoint = { lat: number; lng: number };

export const DISTRICT_CENTERS: Record<string, GeoPoint> = {
  adalar: { lat: 40.870, lng: 29.110 }, arnavutkoy: { lat: 41.185, lng: 28.740 }, atasehir: { lat: 40.984, lng: 29.107 },
  avcilar: { lat: 40.979, lng: 28.722 }, bagcilar: { lat: 41.039, lng: 28.857 }, bahcelievler: { lat: 41.000, lng: 28.862 },
  bakirkoy: { lat: 40.980, lng: 28.873 }, basaksehir: { lat: 41.093, lng: 28.802 }, bayrampasa: { lat: 41.046, lng: 28.903 },
  besiktas: { lat: 41.043, lng: 29.007 }, beykoz: { lat: 41.134, lng: 29.093 }, beylikduzu: { lat: 40.982, lng: 28.640 },
  beyoglu: { lat: 41.032, lng: 28.975 }, buyukcekmece: { lat: 41.021, lng: 28.586 }, catalca: { lat: 41.143, lng: 28.461 },
  cekmekoy: { lat: 41.035, lng: 29.177 }, esenler: { lat: 41.044, lng: 28.876 }, esenyurt: { lat: 41.034, lng: 28.680 },
  eyupsultan: { lat: 41.048, lng: 28.934 }, fatih: { lat: 41.019, lng: 28.940 }, gaziosmanpasa: { lat: 41.065, lng: 28.912 },
  gungoren: { lat: 41.022, lng: 28.873 }, kadikoy: { lat: 40.980, lng: 29.058 }, kagithane: { lat: 41.080, lng: 28.973 },
  kartal: { lat: 40.905, lng: 29.200 }, kucukcekmece: { lat: 41.010, lng: 28.775 }, maltepe: { lat: 40.935, lng: 29.130 },
  pendik: { lat: 40.880, lng: 29.260 }, sancaktepe: { lat: 41.000, lng: 29.230 }, sariyer: { lat: 41.168, lng: 29.050 },
  sile: { lat: 41.176, lng: 29.612 }, silivri: { lat: 41.073, lng: 28.246 }, sisli: { lat: 41.060, lng: 28.987 },
  sultanbeyli: { lat: 40.968, lng: 29.262 }, sultangazi: { lat: 41.107, lng: 28.868 }, tuzla: { lat: 40.816, lng: 29.300 },
  umraniye: { lat: 41.025, lng: 29.125 }, uskudar: { lat: 41.025, lng: 29.035 }, zeytinburnu: { lat: 40.994, lng: 28.904 },
};

/** Ad ya da slug karşılaştırması için: küçük harf, Türkçe karakterler sadeleşir ("Kadıköy" → "kadikoy"). */
export const foldPlace = (value: string) =>
  value.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");

export function haversineMeters(a: GeoPoint, b: GeoPoint) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const isValidPoint = (value: unknown): value is GeoPoint =>
  Boolean(value) && typeof (value as GeoPoint).lat === "number" && typeof (value as GeoPoint).lng === "number"
  && Number.isFinite((value as GeoPoint).lat) && Number.isFinite((value as GeoPoint).lng)
  && Math.abs((value as GeoPoint).lat) <= 90 && Math.abs((value as GeoPoint).lng) <= 180;

/** Hizmet bölgesi (İstanbul ve çevresi). Dışındaki konumda ilçe tahmini yapılmaz. */
export const inIstanbul = (p: GeoPoint) => p.lat >= 40.78 && p.lat <= 41.62 && p.lng >= 27.95 && p.lng <= 29.95;

/** Gizlilik ve önbellek için koordinatı yaklaşık 11 m hassasiyete yuvarlar. */
export const roundPoint = (p: GeoPoint, digits = 4): GeoPoint => ({ lat: Number(p.lat.toFixed(digits)), lng: Number(p.lng.toFixed(digits)) });

/** GPS noktasına en yakın ilçe merkezi (İstanbul dışında null). */
export function nearestDistrictSlug(p: GeoPoint): string | null {
  if (!inIstanbul(p)) return null;
  let best: string | null = null, bestMeters = Infinity;
  for (const [slug, center] of Object.entries(DISTRICT_CENTERS)) {
    const d = haversineMeters(p, center);
    if (d < bestMeters) { best = slug; bestMeters = d; }
  }
  return best;
}

/** Adres çözümleyicisinden gelen yer adlarından (ilçe, semt, şehir) İstanbul ilçesini bulur. */
export function districtFromNames(names: (string | null | undefined)[]): string | null {
  for (const name of names) {
    if (!name) continue;
    const folded = foldPlace(name);
    if (folded in DISTRICT_CENTERS) return folded;
    // "Eyüp" → "eyupsultan" gibi eski adlar.
    if (folded === "eyup") return "eyupsultan";
  }
  return null;
}

/** Şehir içi yol uzunluğu kuş uçuşunun yaklaşık 1,3 katı; ortalama 20 km/sa (İstanbul trafiği). */
export const ROAD_FACTOR = 1.3;
export const travelMinutes = (meters: number) => Math.max(3, Math.round((meters * ROAD_FACTOR) / 1000 / 20 * 60));

/** "350 m", "1,2 km", "12 km" (dile göre ondalık ayıracı). */
export function distanceLabel(meters: number, locale = "tr-TR") {
  if (meters < 950) return `${Math.max(100, Math.round(meters / 50) * 50)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString(locale, { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
