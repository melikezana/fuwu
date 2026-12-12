import * as Location from "expo-location";
import { Platform } from "react-native";
import { create } from "zustand";
import { readPref, writePref } from "./prefs";

// Müşterinin konumu (Getir / Uber kalıbı): "Konumumu kullan" ile GPS'ten ilçe, mahalle ve sokak bulunur.
// Adres çözümlemesi cihazın kendi servisiyle yapılır (iOS / Android); FUWU'ya yalnızca Fuwi'ye soru sorarken
// yaklaşık uzaklık için nokta ve sipariş varış noktası gider, hesapta saklanmaz. İzin yalnızca düğmeye basınca istenir.

export type GeoPoint = { lat: number; lng: number };
export type SavedLocation = {
  lat: number | null; lng: number | null; accuracy: number | null;
  /** İlçe slug'ı ("kadikoy"). */
  district: string | null;
  /** Mahalle/semt ("Caferağa Mah."). */
  area: string | null;
  /** Mahalle, sokak ve numara (cihaz çözümleyicisinden). */
  line: string | null;
  /** Biliniyorsa site / apartman adı (cihaz çözümleyicisinin "name" alanı). */
  building?: string | null;
  source: "gps" | "manual";
  at: number;
};
export type LocateError = "denied" | "unavailable" | "outside";

// İstanbul ilçelerinin yaklaşık merkezleri (sitedeki src/lib/geo/istanbul.ts ile aynı).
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

export const foldPlace = (value: string) =>
  value.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");

export function meters(a: GeoPoint, b: GeoPoint) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const inIstanbul = (p: GeoPoint) => p.lat >= 40.78 && p.lat <= 41.62 && p.lng >= 27.95 && p.lng <= 29.95;

export function nearestDistrict(p: GeoPoint): string | null {
  if (!inIstanbul(p)) return null;
  let best: string | null = null, bestMeters = Infinity;
  for (const [slug, center] of Object.entries(DISTRICT_CENTERS)) {
    const d = meters(p, center);
    if (d < bestMeters) { best = slug; bestMeters = d; }
  }
  return best;
}

export function districtFromNames(names: (string | null | undefined)[]): string | null {
  for (const name of names) {
    if (!name) continue;
    const folded = foldPlace(name);
    if (folded in DISTRICT_CENTERS) return folded;
    if (folded === "eyup") return "eyupsultan";
  }
  return null;
}

export const pointOf = (location: SavedLocation | null): GeoPoint | null =>
  location?.source === "gps" && location.lat != null && location.lng != null ? { lat: location.lat, lng: location.lng } : null;

/** Cihazın adres çözümleyicisinden "Caferağa Mah., Moda Cd. No: 12" (ilçe ayrı). */
function placeOf(address: Location.LocationGeocodedAddress | undefined): { district: string | null; area: string | null; line: string | null; building: string | null } {
  if (!address) return { district: null, area: null, line: null, building: null };
  // Türkiye'de iOS genelde subregion = ilçe, district = mahalle; Android'de değişebilir: hepsi denenir.
  const district = districtFromNames([address.subregion, address.district, address.city, address.region]);
  const areaRaw = address.district && foldPlace(address.district) !== district ? address.district : null;
  const area = areaRaw?.replace(/\s+Mahallesi$/i, " Mah.") ?? null;
  const street = [address.street, address.streetNumber ? `No: ${address.streetNumber}` : null].filter(Boolean).join(" ");
  // iOS "name" çoğu zaman bina / site adıdır; sokak + numara tekrarıysa ya da yalnız rakamsa alınmaz.
  const name = address.name?.trim() ?? "";
  const plain = (value: string | null | undefined) => (value ? foldPlace(value) : "");
  const own = plain(name);
  const repeats = [address.street, areaRaw, address.city, address.subregion, address.region, `${address.street ?? ""}${address.streetNumber ?? ""}`, `${address.streetNumber ?? ""}${address.street ?? ""}`]
    .some((value) => { const v = plain(value); return Boolean(v) && (own === v || own.includes(v)); });
  const building = name && !/^\d+[a-z]?$/i.test(name) && !repeats ? name.slice(0, 80) : null;
  return { district, area, line: [area, street || null].filter(Boolean).join(", ") || null, building };
}

type Store = { location: SavedLocation | null; locating: boolean; error: LocateError | null };
export const useCustomerLocation = create<Store>(() => ({ location: readPref<SavedLocation | null>("konum", null), locating: false, error: null }));

function save(location: SavedLocation | null) {
  writePref("konum", location);
  useCustomerLocation.setState({ location });
}

/** İzin zaten verilmiş mi (yeni izin penceresi açmadan). Web önizlemesinde tarayıcıya sorulur. */
export async function locationAlreadyAllowed() {
  try {
    if (Platform.OS === "web") return (await navigator.permissions?.query({ name: "geolocation" }))?.state === "granted";
    return (await Location.getForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Konumu alır (gerekirse izin ister), ilçe/mahalle/sokağı bulur ve saklar. */
export async function locate(ask = true): Promise<SavedLocation | LocateError> {
  useCustomerLocation.setState({ locating: true, error: null });
  const fail = (error: LocateError) => { useCustomerLocation.setState({ locating: false, error }); return error; };
  try {
    const permission = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
    if (!permission.granted) return fail("denied");
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15000)),
    ]) ?? await Location.getLastKnownPositionAsync();
    if (!fix) return fail("unavailable");
    const point = { lat: Number(fix.coords.latitude.toFixed(5)), lng: Number(fix.coords.longitude.toFixed(5)) };
    if (!inIstanbul(point)) return fail("outside");
    let place: ReturnType<typeof placeOf> = { district: null, area: null, line: null, building: null };
    if (Platform.OS !== "web") {
      try { place = placeOf((await Location.reverseGeocodeAsync({ latitude: point.lat, longitude: point.lng }))[0]); } catch { /* ilçe merkezden bulunur */ }
    }
    const value: SavedLocation = { ...point, accuracy: Math.round(fix.coords.accuracy ?? 50), district: place.district ?? nearestDistrict(point), area: place.area, line: place.line, building: place.building, source: "gps", at: Date.now() };
    save(value);
    useCustomerLocation.setState({ locating: false });
    return value;
  } catch {
    return fail("unavailable");
  }
}

/** İlçe elle seçildi: konum noktası silinir (eski nokta yanlış ilçeye uzaklık hesaplatmasın). */
export function setManualDistrict(district: string) {
  save({ lat: null, lng: null, accuracy: null, district, area: null, line: null, source: "manual", at: Date.now() });
  useCustomerLocation.setState({ error: null });
}

/** "350 m · ~3 dk" / "1,2 km · ~5 dk" (dile göre birim). */
export function distanceText(m: number, unit: { km: string; m: string; min: string }, intl: string, approx = false) {
  const value = m < 950 ? `${Math.max(100, Math.round(m / 50) * 50)} ${unit.m}` : `${(m / 1000).toLocaleString(intl, { maximumFractionDigits: m < 10_000 ? 1 : 0 })} ${unit.km}`;
  const minutes = Math.max(3, Math.round((m * 1.3) / 1000 / 20 * 60));
  return `${approx ? "~" : ""}${value} · ~${minutes} ${unit.min}`;
}
