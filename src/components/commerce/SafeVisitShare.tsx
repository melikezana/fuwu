"use client";
import { useState } from "react";
import { Share2 } from "lucide-react";

/**
 * FUWU Safe Visit: müşteri randevu bilgisini güvendiği birine paylaşır (yalnız yaşayanların güvenlik kaygısı).
 * Paylaşılan metin adres, telefon ya da kapı kodu içermez: hizmet, usta adı, saat ve sipariş numarası.
 */
export function SafeVisitShare({ orderCode, service, providerName, when }: { orderCode: string; service: string; providerName: string; when: string }) {
  const [state, setState] = useState<"idle" | "copied" | "shared" | "failed">("idle");
  const text = `FUWU randevum: ${service} · usta ${providerName} · ${when}. Sipariş no: ${orderCode}. Usta FUWU'da belgeleriyle doğrulanmış, kapıda Face ID ve kapı koduyla başlıyor.`;
  async function share() {
    try {
      if (typeof navigator !== "undefined" && navigator.share) { await navigator.share({ title: "FUWU randevum", text }); setState("shared"); return; }
      await navigator.clipboard.writeText(text); setState("copied");
    } catch { setState("failed"); }
  }
  return <div className="commerce-fallback">
    <button type="button" className="commerce-secondary" onClick={share}><Share2 size={16} aria-hidden /> Randevuyu yakınınla paylaş</button>
    <p className="commerce-help" role="status">{state === "copied" ? "Randevu özeti kopyalandı; dilediğin kişiye gönder." : state === "shared" ? "Paylaşıldı." : state === "failed" ? "Paylaşılamadı; özeti sipariş ekranından okuyabilirsin." : "Adres, telefon ve kapı kodu paylaşılmaz; yalnızca hizmet, usta adı ve saat."}</p>
  </div>;
}
