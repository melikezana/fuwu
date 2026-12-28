import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { api, ApiError } from "./api";
import { supabase } from "./supabase";
import { useDemoOrders } from "@/store/demoOrders";
import type { OrderStatus } from "./types";

// İki taraflı konum doğrulaması (Martı TAG kalıbı). Sunucu kuralları: 200 m, en fazla 2 dk'lık ve ≤150 m doğrulukta konum.
// Karşı tarafın koordinatı hiç gelmez; yalnızca mesafe ve yakınlık bilgisi.
export type Presence = {
  customer_shared: boolean;
  provider_shared: boolean;
  distance_m: number | null;
  near: boolean;
  site_set: boolean;
  provider_at_site: boolean;
  customer_at_site: boolean;
  radius_m: number;
  side: "customer" | "provider";
};

export const PRESENCE_STATUSES: OrderStatus[] = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];
const SEND_EVERY_MS = 10_000;

export type LocationPermission = "unknown" | "granted" | "denied";

export async function locationPermission(): Promise<LocationPermission> {
  if (Platform.OS === "web") return "unknown";
  const { status } = await Location.getForegroundPermissionsAsync();
  return status === "granted" ? "granted" : status === "denied" ? "denied" : "unknown";
}

/** Yalnızca uygulama açıkken konum izni ister; arka planda konum alınmaz. */
export async function askLocationPermission(): Promise<LocationPermission> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === "granted" ? "granted" : "denied";
}

type Fix = { latitude: number; longitude: number; accuracy: number | null; measuredAt?: number | null };

/** Cihazın GPS ölçüm zamanı da gider: sunucu 90 sn'den eski konumu reddeder, hız sıçramasını sahte konum sinyali sayar (web ile aynı sözleşme). */
async function sendLocation(orderId: string, coords: Fix) {
  const data = await api<{ presence: Presence }>(`/api/commerce/orders/${orderId}`, {
    method: "POST",
    auth: true,
    body: { action: "location", lat: coords.latitude, lng: coords.longitude, accuracy: Math.round(coords.accuracy ?? 50), measuredAt: coords.measuredAt ?? undefined },
  });
  return data.presence;
}

/** Demo: örnek siparişin mesafesinden sunucu cevabıyla aynı şekli üretir. */
function demoPresence(distance: number | null | undefined, site: boolean): Presence {
  const d = distance ?? null;
  return { customer_shared: true, provider_shared: d != null, distance_m: d, near: d != null && d <= 200, site_set: site, provider_at_site: site, customer_at_site: site, radius_m: 200, side: "customer" };
}

/**
 * Sipariş ekranı açıkken konumu 10 saniyede bir paylaşır ve son durumu döndürür.
 * İzin yoksa hiçbir şey göndermez; kullanıcı "Konumumu aç" ile izin verir.
 */
export function usePresence(orderId: string, status: OrderStatus | undefined) {
  const demo = !supabase;
  const active = Boolean(status && PRESENCE_STATUSES.includes(status));
  const [permission, setPermission] = useState<LocationPermission>("unknown");
  const [remote, setRemote] = useState<Presence | null>(null);
  const [error, setError] = useState("");
  // Randevu penceresi dışında (başlamamış işte randevudan 3 saat öncesine kadar) sunucu paylaşımı kabul etmez.
  const [closed, setClosed] = useState(false);
  const last = useRef<Fix | null>(null);
  const demoOrder = useDemoOrders((s) => s.orders.find((o) => o.id === orderId));

  useEffect(() => {
    if (!active || demo) return;
    let alive = true;
    locationPermission().then((p) => alive && setPermission(p)).catch(() => {});
    return () => { alive = false; };
  }, [active, demo]);

  useEffect(() => {
    if (!active || demo || closed || permission !== "granted") return;
    let stopped = false;
    let subscription: Location.LocationSubscription | null = null;
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 }, (position) => { last.current = { ...position.coords, measuredAt: position.timestamp }; })
      .then((s) => { if (stopped) s.remove(); else subscription = s; })
      .catch(() => setError("Konum alınamadı. Konum servisinin açık olduğundan emin ol."));
    const send = async () => {
      if (stopped || !last.current) return;
      try {
        const p = await sendLocation(orderId, last.current);
        if (!stopped) { setRemote(p); setError(""); }
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && e.code === "presence_closed") setClosed(true);
        else setError("Konum gönderilemedi. Bağlantını kontrol et.");
      }
    };
    const first = setTimeout(send, 1500);
    const timer = setInterval(send, SEND_EVERY_MS);
    return () => { stopped = true; subscription?.remove(); clearTimeout(first); clearInterval(timer); };
  }, [active, demo, closed, permission, orderId]);

  const request = async () => {
    if (demo) return;
    setPermission(await askLocationPermission());
  };

  /** Önemli adımdan hemen önce (hizmeti onayla) taze konum gönderir; alınamazsa null. */
  const sendNow = async (): Promise<Presence | null> => {
    if (demo || !active || permission !== "granted") return null;
    try {
      const position = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 12000)),
      ]);
      const coords: Fix | null = position ? { ...position.coords, measuredAt: position.timestamp } : last.current;
      if (!coords) return null;
      const p = await sendLocation(orderId, coords);
      setRemote(p); setError("");
      return p;
    } catch {
      return null;
    }
  };

  if (demo) {
    return { demo, active, closed: false, permission: "granted" as LocationPermission, presence: active && demoOrder ? demoPresence(demoOrder.demo_distance_m, Boolean(demoOrder.arrival_verified_at)) : null, error: "", request, sendNow };
  }
  return { demo, active, closed, permission, presence: active ? remote : null, error, request, sendNow };
}

export function distanceText(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1).replace(".", ",")} km` : `${meters} m`;
}
