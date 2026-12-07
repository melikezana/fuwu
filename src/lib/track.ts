import type { Position } from "./contact";

// Usta yoldayken iki taraflı canlı takip (Martı TAG mantığı): usta haritada müşteriye yaklaşır,
// aşamalar mesafeye göre değişir; "yaklaşıyor" ve "kapıda" anlarında müşteri titreşimle uyarılır.
// Eşikler sunucudaki kuralla aynı: kapı kodu yalnızca ≤200 m'de (iki taraf yan yanayken) üretilir.

export type TrackStage = "way" | "near" | "door";

export const NEAR_METERS = 1000;
export const DOOR_METERS = 200;
/** İstanbul içi ortalama: ~20 km/sa (dakikada ~330 m); kuş uçuşu mesafe yol payıyla 1,3 ile çarpılır. */
const CITY_METERS_PER_MIN = 330;
const ROAD_FACTOR = 1.3;

/** İki nokta arası kuş uçuşu mesafe (metre). */
export function meters(a: Position, b: Position) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function stageFor(distance: number): TrackStage {
  return distance <= DOOR_METERS ? "door" : distance <= NEAR_METERS ? "near" : "way";
}

export function etaMinutes(distance: number) {
  return Math.max(1, Math.round((distance * ROAD_FACTOR) / CITY_METERS_PER_MIN));
}

export function stageText(stage: TrackStage, distance: number) {
  if (stage === "door") return "Ustan kapıda";
  const eta = etaMinutes(distance);
  return stage === "near" ? `Ustan yaklaşıyor · ~${eta} dk` : `Ustan yolda · ~${eta} dk`;
}

/** Aşama değişince müşteriye gösterilecek kısa uyarı (Martı'daki "sürücü yaklaştı" bildirimi gibi). */
export function stageAlert(stage: TrackStage) {
  return stage === "door" ? "Ustan kapıda. Konumun açıksa kapı kodun birazdan belirir." : stage === "near" ? "Ustan yaklaştı, birkaç dakikaya kapında." : null;
}

/** Demo: usta yola çıktığı andan itibaren saniyede ~12 m yaklaşır, kapıya "Demo: usta kapıya gelsin" ile varır. */
export function demoProviderPoint(home: Position, startMeters: number, sinceIso: string | null | undefined, now = Date.now()): Position {
  const elapsed = sinceIso ? Math.max(0, (now - Date.parse(sinceIso)) / 1000) : 0;
  const d = startMeters > DOOR_METERS ? Math.max(250, startMeters - elapsed * 12) : startMeters;
  const bearing = (40 * Math.PI) / 180;
  return {
    lat: home.lat + (d * Math.cos(bearing)) / 111_320,
    lng: home.lng + (d * Math.sin(bearing)) / (111_320 * Math.cos((home.lat * Math.PI) / 180)),
  };
}
