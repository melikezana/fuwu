"use client";

import { ExternalLink } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { detectInAppBrowser } from "@/lib/browser/in-app";

/**
 * WhatsApp/Instagram içinden açılan sayfalarda Face ID ve e-posta bağlantısı çalışmaz.
 * Kullanıcıya nedenini söyler ve bağlantıyı kopyalatır; Safari/Chrome'da açınca her şey çalışır.
 */
export function OpenInBrowserBanner({ reason = "Giriş, Face ID ve bildirimler bu uygulamanın içindeki tarayıcıda çalışmaz." }: { reason?: string }) {
  // Sunucuda bilinmez (null), istemcide kullanıcı ajanından okunur; hidrasyon uyuşmazlığı olmaz.
  const app = useSyncExternalStore(() => () => undefined, () => detectInAppBrowser(), () => null);
  const [copied, setCopied] = useState(false);
  if (!app) return null;
  async function copy() {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <aside className="commerce-warning open-in-browser" role="status" data-testid="open-in-browser">
      <span><strong>{app} içinde açtın.</strong> {reason} {"Bağlantıyı kopyala, Safari ya da Chrome'a yapıştır."}</span>
      <button type="button" className="commerce-secondary" onClick={copy}><ExternalLink size={16} aria-hidden /> {copied ? "Kopyalandı" : "Bağlantıyı kopyala"}</button>
    </aside>
  );
}
