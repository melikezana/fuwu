"use client";
import { useEffect, useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";

// İş sürerken (usta yolda / işte) konum açık olmalı: kapalıysa sipariş ekranı yerine yalnızca "konumu aç" kartı görünür.
// Konum bu bileşenden gönderilmez; yalnızca iznin ve konum servisinin açık olduğu denetlenir.
type GateState = "checking" | "ok" | "prompt" | "denied" | "off";

export function LocationGate({ active, children }: { active: boolean; children: ReactNode }) {
  const [state, setState] = useState<GateState>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let alive = true, watch: number | null = null, permission: PermissionStatus | null = null;
    const startWatch = () => {
      if (watch !== null) return;
      watch = navigator.geolocation.watchPosition(
        () => { if (alive) setState("ok"); },
        error => { if (alive) setState(error.code === error.PERMISSION_DENIED ? "denied" : error.code === error.POSITION_UNAVAILABLE ? "off" : "ok"); },
        { enableHighAccuracy: false, maximumAge: 60_000, timeout: 20_000 },
      );
    };
    const apply = (value: PermissionState) => {
      if (!alive) return;
      if (value === "denied") setState("denied");
      else if (value === "prompt" && attempt === 0) setState("prompt");
      else startWatch();
    };
    if (typeof navigator === "undefined" || !navigator.geolocation) { void Promise.resolve().then(() => { if (alive) setState("off"); }); return () => { alive = false; }; }
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: "geolocation" }).then(status => {
        permission = status; apply(status.state);
        status.onchange = () => apply(status.state);
      }, () => startWatch());
    } else startWatch();
    return () => { alive = false; if (watch !== null) navigator.geolocation.clearWatch(watch); if (permission) permission.onchange = null; };
  }, [active, attempt]);

  if (!active || state === "ok" || state === "checking") return <>{children}</>;
  const text = state === "denied"
    ? "Tarayıcı ya da uygulama ayarlarından bu site için Konum iznini aç, sonra Tekrar dene'ye bas."
    : state === "off"
      ? "Telefonunun konum servisi kapalı görünüyor. Konumu açıp Tekrar dene'ye bas."
      : "İş sürerken müşterin seni canlı izler ve kapı kodu ikinizin konumuyla açılır. Devam etmek için konumunu aç.";
  return <div className="commerce-page commerce-order-page">
    <section className="commerce-panel" role="alert" aria-live="assertive">
      <h2><MapPin size={20} aria-hidden /> İş sürerken konum açık olmalı</h2>
      <p className="commerce-help">{text}</p>
      <button type="button" className="commerce-button" onClick={() => { setState("checking"); setAttempt(n => n + 1); }}>{state === "prompt" ? "Konumu aç" : "Tekrar dene"}</button>
    </section>
  </div>;
}
