"use client";
import { useEffect, useState } from "react";
import { Navigation } from "lucide-react";

// Usta yoldayken iki taraflı canlı takip (Martı TAG / Uber kalıbı), mobil uygulamadaki haritanın web karşılığı:
// usta ve sen aynı haritada, aradaki yol kesikli çizgi, aşama (yolda → yaklaşıyor → kapıda) ve tahmini varış.
// Konum yalnızca o siparişin müşterisine ve yalnızca "yolda" durumunda döner (trust_provider_position).
// Hedef nokta: müşteri adresi konumdan seçtiyse siparişin varış noktası (sunucudan, yalnızca bu siparişin müşterisine);
// değilse müşterinin o anki konumu: izin zaten verilmişse okunur, verilmemişse "Konumumu göster" ile istenir.
// Müşterinin konumu bu bileşenden hiçbir yere gönderilmez (yalnızca tahmini varış süresi için).

type Point = { lat: number; lng: number };
type ProviderPosition = Point & { accuracy_m: number; recorded_at: string };

const POLL_MS = 5_000;
const TILE = 256;
const MAP_HEIGHT = 240;
const HALF_SPAN_X = 640;
const CITY_METERS_PER_MIN = 330;
const ROAD_FACTOR = 1.3;
export const NEAR_METERS = 1000;
export const DOOR_METERS = 200;
export type TrackStage = "way" | "near" | "door";
export const stageFor = (distance: number): TrackStage => (distance <= DOOR_METERS ? "door" : distance <= NEAR_METERS ? "near" : "way");

export function haversineMeters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Web Mercator: enlem/boylamı verilen yakınlaştırmada dünya pikseline çevirir. */
export function project(p: Point, zoom: number) {
  const size = TILE * 2 ** zoom, lat = (Math.max(-85, Math.min(85, p.lat)) * Math.PI) / 180;
  return { x: ((p.lng + 180) / 360) * size, y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * size };
}

/** İki nokta dar telefon ekranında da (≈300 px) birlikte görünsün diye en yakın uygun ölçek. */
export function pickZoom(a: Point, b: Point | null) {
  if (!b) return 16;
  for (let zoom = 17; zoom >= 10; zoom--) {
    const pa = project(a, zoom), pb = project(b, zoom);
    if (Math.abs(pa.x - pb.x) <= 220 && Math.abs(pa.y - pb.y) <= MAP_HEIGHT - 70) return zoom;
  }
  return 10;
}

export function etaMinutes(meters: number | null) {
  return meters == null ? null : Math.max(1, Math.round((meters * ROAD_FACTOR) / CITY_METERS_PER_MIN));
}

function secondsAgo(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 60 ? `${s} sn önce` : `${Math.round(s / 60)} dk önce`;
}

// admin: aynı harita, admin ucundan (yalnızca ustanın konumu); müşterinin konumu istenmez.
export function ProviderLiveMap({ orderId, providerName, viewer = "customer" }: { orderId: string; providerName: string; viewer?: "customer" | "admin" }) {
  const [position, setPosition] = useState<ProviderPosition | null>(null);
  const [serverDistance, setServerDistance] = useState<number | null>(null);
  const [home, setHome] = useState<Point | null>(null);
  const [destination, setDestination] = useState<Point | null>(null);
  const [asking, setAsking] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let alive = true;
    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetch(viewer === "admin" ? `/api/admin/orders/${orderId}/live` : `/api/commerce/orders/${orderId}`, { cache: "no-store" })
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          if (!alive || !d) return;
          const p = d.providerPosition;
          setPosition(p && typeof p.lat === "number" && typeof p.lng === "number" ? (p as ProviderPosition) : null);
          setServerDistance(typeof d.presence?.distance_m === "number" ? d.presence.distance_m : null);
          const dest = d.destination;
          setDestination(dest && typeof dest.lat === "number" && typeof dest.lng === "number" ? { lat: dest.lat, lng: dest.lng } : null);
          setNow(Date.now());
        })
        .catch(() => {})
        .finally(() => { if (alive) setLoaded(true); });
    };
    tick();
    const timer = setInterval(tick, POLL_MS);
    // Müşterinin konumu: yalnızca izin zaten verilmişse; yeni izin istenmez.
    if (viewer === "customer" && typeof navigator !== "undefined" && navigator.geolocation && navigator.permissions?.query) {
      navigator.permissions.query({ name: "geolocation" }).then(state => {
        if (state.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(
          p => { if (alive) setHome({ lat: p.coords.latitude, lng: p.coords.longitude }); },
          () => {},
          { maximumAge: 120_000, timeout: 8000 },
        );
      }, () => {});
    }
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { alive = false; clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [orderId, viewer]);

  const target = destination ?? home;
  const showMe = () => {
    if (!navigator.geolocation) return;
    setAsking(true);
    navigator.geolocation.getCurrentPosition(p => { setHome({ lat: p.coords.latitude, lng: p.coords.longitude }); setAsking(false); }, () => setAsking(false), { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 });
  };
  const meters = position && target ? Math.round(haversineMeters(position, target)) : serverDistance;
  const eta = etaMinutes(meters);
  const stage = meters == null ? null : stageFor(meters);
  const headline = stage === "door" ? `${providerName} kapıda` : eta ? `${providerName} ${stage === "near" ? "yaklaşıyor" : "yolda"} · ~${eta} dk` : `${providerName} yolda`;

  if (!position) {
    return <section className="commerce-panel live-map-panel" aria-live="polite">
      <h2><Navigation size={19} aria-hidden /> {headline}</h2>
      <p className="commerce-help">{loaded ? viewer === "admin" ? "Ustanın konumu henüz gelmedi." : "Ustanın konumu bekleniyor. Usta sipariş ekranında konumunu açınca burada haritada görünecek." : "Ustanın konumu yükleniyor…"}</p>
    </section>;
  }

  const zoom = pickZoom(position, target);
  const pp = project(position, zoom);
  const ph = target ? project(target, zoom) : null;
  const cx = ph ? (pp.x + ph.x) / 2 : pp.x, cy = ph ? (pp.y + ph.y) / 2 : pp.y;
  const n = 2 ** zoom;
  const tiles: { key: string; src: string; left: number; top: number }[] = [];
  for (let ty = Math.floor((cy - MAP_HEIGHT / 2) / TILE); ty <= Math.floor((cy + MAP_HEIGHT / 2) / TILE); ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor((cx - HALF_SPAN_X) / TILE); tx <= Math.floor((cx + HALF_SPAN_X) / TILE); tx++) {
      const wx = ((tx % n) + n) % n;
      tiles.push({ key: `${zoom}/${tx}/${ty}`, src: `https://tile.openstreetmap.org/${zoom}/${wx}/${ty}.png`, left: tx * TILE - cx, top: ty * TILE - cy });
    }
  }
  const at = (p: { x: number; y: number }) => ({ left: `calc(50% + ${Math.round(p.x - cx)}px)`, top: `calc(50% + ${Math.round(p.y - cy)}px)` });
  // Usta ile sen arasındaki kesikli çizgi: başlangıcı ustada, açısı ve boyu iki nokta arasından.
  const route = (from: { x: number; y: number }, to: { x: number; y: number }) => ({ ...at(from), width: `${Math.round(Math.hypot(to.x - from.x, to.y - from.y))}px`, transform: `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad)` });

  return <section className="commerce-panel live-map-panel" aria-live="polite">
    <h2 className={stage ? `live-map-stage is-${stage}` : undefined}><Navigation size={19} aria-hidden /> {headline}</h2>
    <div className="live-map" role="img" aria-label={`Haritada ${providerName} ve ${destination ? "hizmet adresin" : home ? "senin konumun" : "ustanın konumu"}${meters != null ? `; aradaki mesafe yaklaşık ${meters >= 1000 ? `${(meters / 1000).toFixed(1).replace(".", ",")} km` : `${meters} m`}` : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Harita karoları 256 px sabit; next/image optimizasyonu gereksiz trafik ve gecikme ekler. */}
      {tiles.map(t => <img key={t.key} className="live-map-tile" src={t.src} alt="" width={TILE} height={TILE} loading="lazy" decoding="async" draggable={false} style={{ left: `calc(50% + ${Math.round(t.left)}px)`, top: `calc(50% + ${Math.round(t.top)}px)` }} />)}
      {ph && <span className="live-map-route" style={route(pp, ph)} aria-hidden />}
      {ph && <span className="live-map-pin is-home" style={at(ph)} aria-hidden>{destination ? "Adres" : "Sen"}</span>}
      <span className="live-map-pin is-provider" style={at(pp)} aria-hidden>Usta</span>
      <a className="live-map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap katkıcıları</a>
    </div>
    <p className="commerce-help">Konum {secondsAgo(position.recorded_at, now)} güncellendi · 5 saniyede bir yenilenir.</p>
    {!target && viewer === "customer" && <button type="button" className="commerce-secondary" onClick={showMe} disabled={asking}><Navigation size={16} aria-hidden /> {asking ? "Konumun bulunuyor…" : "Konumumu göster (tahmini varış için)"}</button>}
  </section>;
}
