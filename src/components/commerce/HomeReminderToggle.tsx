"use client";
import { useState } from "react";
import { BellRing } from "lucide-react";

/** FUWU Home: tamamlanmış hizmet için isteğe bağlı bakım hatırlatması (ay). Konut verisi istenmez; yalnızca sipariş ve süre. */
export function HomeReminderToggle({ orderId, months: initial, suggested }: { orderId: string; months: number | null; suggested: number }) {
  const [months, setMonths] = useState<number | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(next: number | null) {
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}/home-reminder`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ months: next }) });
      if (!response.ok) throw new Error("failed");
      setMonths(next);
    } catch { setError("Hatırlatma kaydedilemedi; tekrar dene."); } finally { setBusy(false); }
  }
  return <div className="commerce-fallback">
    <label className="commerce-help" htmlFor={`reminder-${orderId}`}><BellRing size={14} aria-hidden /> Bakım hatırlatması</label>
    <select id={`reminder-${orderId}`} className="premium-control" value={months ?? ""} disabled={busy} onChange={e => void save(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">Hatırlatma yok</option>
      {[...new Set([3, 6, 12, ...(months && ![3, 6, 12].includes(months) ? [months] : [])])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{m} ay sonra{m === suggested ? " (önerilen)" : ""}</option>)}
    </select>
    {error && <p role="alert" className="commerce-error">{error}</p>}
  </div>;
}
