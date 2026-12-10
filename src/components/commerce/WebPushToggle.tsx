"use client";
import { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";

const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}

type State = "hidden" | "idle" | "busy" | "on" | "blocked" | "failed";

/**
 * Sipariş sayfasında "Usta yola çıkınca haber ver": tarayıcı bildirimine abone olur. İzin yalnızca
 * düğmeye basınca istenir. Tarayıcı desteklemiyorsa, anahtar tanımlı değilse ya da izin reddedildiyse görünmez.
 */
export function WebPushToggle({ audience = "customer" }: { audience?: "customer" | "provider" } = {}) {
  const pro = audience === "provider";
  const [state, setState] = useState<State>("hidden");

  useEffect(() => {
    if (!publicKey || typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    if (Notification.permission === "denied") return;
    let alive = true;
    navigator.serviceWorker.ready
      .then(registration => registration.pushManager.getSubscription())
      .then(existing => { if (alive) setState(existing && Notification.permission === "granted" ? "on" : "idle"); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  async function enable() {
    setState("busy");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "blocked" : "idle"); return; }
      const registration = await navigator.serviceWorker.ready;
      const subscription = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const response = await fetch("/api/account/web-push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(subscription.toJSON()) });
      setState(response.ok ? "on" : "failed");
    } catch { setState("failed"); }
  }

  if (state === "hidden") return null;
  if (state === "on") return <p className="commerce-help" role="status"><BellRing size={16} aria-hidden /> {pro ? "Bildirimler açık: yeni randevu, iptal ve müşteri mesajında haber vereceğiz." : "Bildirimler açık: ustan yola çıkınca ve iş bitince haber vereceğiz."}</p>;
  if (state === "blocked") return <p className="commerce-help" role="status">Bildirim izni kapalı. Tarayıcı ayarlarından açabilirsin.</p>;
  return (
    <div className="fusion-actions">
      <button type="button" className="commerce-secondary" disabled={state === "busy"} onClick={enable}><Bell size={16} aria-hidden /> {state === "busy" ? "Açılıyor…" : pro ? "Yeni iş bildirimlerini aç" : "Usta yola çıkınca haber ver"}</button>
      {state === "failed" && <p className="commerce-error" role="alert">Bildirim açılamadı. Biraz sonra yeniden dene.</p>}
    </div>
  );
}
