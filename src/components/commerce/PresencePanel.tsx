"use client";
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import type { OrderStatus } from "@/lib/commerce/types";

// İki taraflı konum doğrulaması (Martı TAG kalıbı): müşteri ve usta konumunu açar; yan yana gelince kapı kodu belirir.
// Karşı tarafın koordinatı hiç gösterilmez, yalnızca mesafe. Konum yalnızca bu sayfa açıkken ve sipariş aktifken paylaşılır.
export type Presence = { customer_shared: boolean; provider_shared: boolean; distance_m: number | null; near: boolean; site_set: boolean; provider_at_site: boolean; customer_at_site: boolean; radius_m: number; side: "customer" | "provider" };

const ACTIVE: OrderStatus[] = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];
// Martı TAG gibi akıcı takip: yolda ve kapıda konum 5 sn'de bir yenilenir (sunucu 3 sn'den sık yazmaz).
const SEND_EVERY_MS = 5_000;

async function postLocation(orderId: string, position: GeolocationPosition) {
  const response = await fetch(`/api/commerce/orders/${orderId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "location", lat: position.coords.latitude, lng: position.coords.longitude, accuracy: Math.round(position.coords.accuracy), measuredAt: position.timestamp }) });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, presence: response.ok && data.presence ? (data.presence as Presence) : null, error: typeof data.error === "string" ? data.error : null };
}

/** Önemli adımlardan hemen önce (işe başla, bitir, onayla) taze konum gönderir; konum alınamazsa null döner. */
// İşlem düğmesi konum yüzünden asla takılı kalmaz: izin reddedildiyse hemen, cevapsız bir izin
// penceresinde ya da zayıf sinyalde en geç 8 sn sonra konumsuz devam edilir (sunucu kuralı yine geçerlidir).
const LOCATION_WAIT_MS = 8000;
export function shareLocationNow(orderId: string): Promise<Presence | null> {
  return new Promise(resolve => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    let settled = false;
    const finish = (value: Presence | null) => { if (!settled) { settled = true; clearTimeout(guard); resolve(value); } };
    const guard = setTimeout(() => finish(null), LOCATION_WAIT_MS);
    const ask = () => navigator.geolocation.getCurrentPosition(
      position => { postLocation(orderId, position).then(r => finish(r.presence), () => finish(null)); },
      () => finish(null),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: LOCATION_WAIT_MS - 500 },
    );
    if (!navigator.permissions?.query) { ask(); return; }
    navigator.permissions.query({ name: "geolocation" }).then(state => (state.state === "denied" ? finish(null) : ask()), ask);
  });
}

function distanceText(meters: number) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1).replace(".", ",")} km` : `${meters} m`;
}

export function PresencePanel({ orderId, status, isProvider, onPresence }: { orderId: string; status: OrderStatus; isProvider: boolean; onPresence?: (presence: Presence) => void }) {
  const [sharing, setSharing] = useState(false);
  const [presence, setPresence] = useState<Presence | null>(null);
  const [problem, setProblem] = useState("");
  const [closed, setClosed] = useState(false);
  const last = useRef<GeolocationPosition | null>(null);
  const report = useRef(onPresence);
  useEffect(() => { report.current = onPresence; }, [onPresence]);
  const active = ACTIVE.includes(status);

  // Daha önce izin verildiyse konum kendiliğinden açılır.
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !navigator.permissions) return;
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then(result => { if (result.state === "granted") setSharing(true); }).catch(() => {});
  }, [active]);

  // Kurye uygulaması kalıbı: yolda/işteyken ekran uyanık tutulur (ekran kilitlenince tarayıcı konumu durdurur),
  // sayfa öne gelince ve bağlantı dönünce konum hemen gönderilir, son başarılı gönderim süresi gösterilir.
  const [sentAt, setSentAt] = useState<number | null>(null);
  // Saat state'te tutulur (render saf kalır); 5 sn'de bir ilerler.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active || !sharing || closed || typeof navigator === "undefined" || !navigator.geolocation) return;
    let stopped = false;
    let lock: { release: () => Promise<void> } | null = null;
    const keepAwake = async () => {
      try {
        const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
        if (!isProvider || !wakeLock || document.visibilityState !== "visible") return;
        lock = await wakeLock.request("screen");
      } catch { /* uyanık tutma desteklenmiyorsa konum yine gönderilir */ }
    };
    const watch = navigator.geolocation.watchPosition(
      position => { last.current = position; setProblem(""); },
      error => setProblem(error.code === error.PERMISSION_DENIED ? "Konum izni kapalı. Tarayıcı ayarlarından bu site için konuma izin ver." : "Konum alınamadı. Açık alanda tekrar dene."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    const send = async () => {
      const position = last.current;
      if (!position || stopped) return;
      try {
        const result = await postLocation(orderId, position);
        if (stopped) return;
        if (result.presence) { setPresence(result.presence); report.current?.(result.presence); const at = Date.now(); setSentAt(at); setNow(at); }
        // Randevu penceresi dışında sunucu paylaşımı kabul etmez: boşuna tekrar denenmez.
        else if (result.error === "presence_closed") setClosed(true);
      } catch { /* bağlantı geri gelince sonraki turda gönderilir */ }
    };
    const onVisible = () => { if (document.visibilityState === "visible") { void keepAwake(); void send(); } };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", send);
    void keepAwake();
    const first = setTimeout(send, 1500);
    const timer = setInterval(send, SEND_EVERY_MS);
    const clock = setInterval(() => setNow(Date.now()), 5_000);
    return () => {
      stopped = true; navigator.geolocation.clearWatch(watch); clearTimeout(first); clearInterval(timer); clearInterval(clock);
      document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", send);
      void lock?.release().catch(() => undefined);
    };
  }, [active, sharing, closed, orderId, isProvider]);

  if (!active) return null;
  const otherShared = presence ? (isProvider ? presence.customer_shared : presence.provider_shared) : false;
  const other = isProvider ? "Müşteri" : "Usta";
  const status_text = closed ? "Konum paylaşımı randevudan 3 saat önce açılır. O zaman bu sayfayı yeniden aç."
    : !sharing ? "Konumun kapalı."
    : !presence ? "Konumun alınıyor…"
    : !otherShared ? `${other} konumunu henüz açmadı.`
    : presence.near ? `${other} yanında (${distanceText(presence.distance_m ?? 0)}).`
    : `${other} ${distanceText(presence.distance_m ?? 0)} uzakta.`;

  return <div className="commerce-code" aria-live="polite">
    <h3><MapPin size={18} aria-hidden /> Konum doğrulaması</h3>
    <p>{status_text}</p>
    {!sharing && <button type="button" className="commerce-button" onClick={() => setSharing(true)}>Konumumu aç</button>}
    <details className="commerce-fallback"><summary>Nasıl çalışır?</summary><p className="commerce-help">{isProvider
      ? `İkiniz de ${presence?.radius_m ?? 200} m içindeyken kapı kodu müşteride belirir. Kodu girerken ve işi bitirirken konumun açık olmalı.`
      : `Usta ${presence?.radius_m ?? 200} m içine gelince kapı kodu burada belirir. Hizmeti onaylarken de konumun açık olmalı.`} Karşı taraf koordinatını değil yalnızca aradaki mesafeyi görür; sipariş kapanınca konum silinir.</p></details>
    {sharing && !closed && isProvider && (() => {
      const age = sentAt ? Math.max(0, Math.round((now - sentAt) / 1000)) : null;
      const stale = age === null ? false : age > 30;
      return <p className={stale ? "commerce-warning" : "commerce-help"} role="status" data-testid="provider-location-status">
        {age === null ? "Konumun gönderiliyor…" : stale ? `Konum ${age} sn'dir gönderilemiyor; bağlantını ve konum iznini kontrol et.` : `Konumun paylaşılıyor · ${age} sn önce`}
      </p>;
    })()}
    {problem && <p role="alert" className="commerce-error">{problem}</p>}
  </div>;
}
