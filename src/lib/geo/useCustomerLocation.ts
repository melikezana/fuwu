"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { inIstanbul, roundPoint } from "@/lib/geo/istanbul";

// Müşterinin konumu (Getir / Uber kalıbı): "Konumumu kullan" ile GPS'ten ilçe ve mahalle bulunur, cihazda saklanır.
// Sunucuya yalnızca Fuwi'ye soru sorarken ve sipariş varış noktası için gider; hesapta tutulmaz.
// Konum izni yalnızca kullanıcı düğmeye bastığında istenir; izin daha önce verildiyse sessizce yenilenir.

export type SavedLocation = {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  /** İlçe slug'ı ("kadikoy"). */
  district: string | null;
  /** Mahalle/semt ("Caferağa Mah."). */
  area: string | null;
  /** Mahalle ve cadde; kesin konumda bina numarası da ("Caferağa Mah., Moda Cd. No: 12"). */
  line: string | null;
  /** Kesin konumda biliniyorsa site / apartman adı. */
  building?: string | null;
  /** Adres "Konumumu kullan" ile bina düzeyinde çözüldü mü (sipariş adresi). */
  precise?: boolean;
  source: "gps" | "manual";
  at: number;
};
export type LocateError = "denied" | "unavailable" | "timeout" | "outside" | "unsupported";

const KEY = "fuwu:konum";
const EVENT = "fuwu:konum-change";
let memory: string | null = null;
let cachedRaw: string | null | undefined;
let cachedValue: SavedLocation | null = null;

function readRaw() {
  try { return localStorage.getItem(KEY); } catch { return memory; }
}

function read(): SavedLocation | null {
  const raw = readRaw();
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  try {
    const value = raw ? (JSON.parse(raw) as SavedLocation) : null;
    cachedValue = value && typeof value.at === "number" ? value : null;
  } catch {
    cachedValue = null;
  }
  return cachedValue;
}

export function saveLocation(value: SavedLocation | null) {
  const raw = value ? JSON.stringify(value) : null;
  try { if (raw) localStorage.setItem(KEY, raw); else localStorage.removeItem(KEY); } catch { memory = raw; }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}

/** Konum izni daha önce verilmiş mi (yeni izin penceresi açmadan). */
export async function locationPermissionGranted() {
  try {
    if (!navigator.permissions?.query) return false;
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false;
  }
}

function position(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }));
}

/**
 * Konum alır, adresi bulur, saklar. Hata durumunda nedeni döner.
 * precise: sipariş adresi için bina düzeyinde (cadde, numara, site adı); varsayılan mahalle düzeyi.
 */
export async function locateCustomer({ precise = false }: { precise?: boolean } = {}): Promise<SavedLocation | LocateError> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return "unsupported";
  let fix: GeolocationPosition;
  try {
    fix = await position();
  } catch (error) {
    const code = (error as GeolocationPositionError)?.code;
    return code === 1 ? "denied" : code === 3 ? "timeout" : "unavailable";
  }
  const point = roundPoint({ lat: fix.coords.latitude, lng: fix.coords.longitude });
  if (!inIstanbul(point)) return "outside";
  let place: { district?: string | null; area?: string | null; line?: string | null; building?: string | null; precise?: boolean } = {};
  try {
    const query = precise
      ? `lat=${fix.coords.latitude.toFixed(5)}&lng=${fix.coords.longitude.toFixed(5)}&precise=1`
      : `lat=${point.lat}&lng=${point.lng}`;
    const response = await fetch(`/api/geo/reverse?${query}`, { cache: "no-store" });
    if (response.ok) place = await response.json();
  } catch {
    // Adres çözümlenemezse yalnızca nokta saklanır; ilçe sunucuda en yakın merkezden bulunur.
  }
  const value: SavedLocation = { ...point, accuracy: Math.round(fix.coords.accuracy), district: place.district ?? null, area: place.area ?? null, line: place.line ?? null, building: place.building ?? null, precise: place.precise === true, source: "gps", at: Date.now() };
  saveLocation(value);
  return value;
}

export function useCustomerLocation() {
  const location = useSyncExternalStore(subscribe, read, () => null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<LocateError | null>(null);

  const locate = useCallback(async (options?: { precise?: boolean }) => {
    setLocating(true);
    setError(null);
    const result = await locateCustomer(options);
    setLocating(false);
    if (typeof result === "string") { setError(result); return null; }
    return result;
  }, []);

  /** İlçeyi elle seçince: konum noktası silinir (eski nokta yanlış ilçeye uzaklık hesaplatmasın). */
  const setManualDistrict = useCallback((district: string) => {
    saveLocation({ lat: null, lng: null, accuracy: null, district, area: null, line: null, source: "manual", at: Date.now() });
  }, []);

  return { location, locating, error, locate, setManualDistrict };
}
