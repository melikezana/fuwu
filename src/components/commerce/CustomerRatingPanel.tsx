"use client";
import { useEffect, useState } from "react";
import { Star } from "lucide-react";

// Çift taraflı puanlama (Martı/Uber kalıbı): usta müşterinin yalnızca toplam puanını görür ve iş bitince müşteriyi puanlar.
type Rating = { average: number | null; count: number; rated: boolean; can_rate: boolean };
const tags: [string, string][] = [["nazik", "Nazik"], ["zamaninda", "Zamanında hazırdı"], ["adres_dogru", "Adres doğruydu"], ["iletisim_kolay", "İletişim kolaydı"], ["is_alani_hazir", "Çalışma alanı hazırdı"], ["gec_kaldi", "Bekletti"], ["adres_yanlis", "Adres yanlıştı"], ["iletisim_zor", "Ulaşmak zordu"], ["kaba", "Kaba davrandı"]];

export function CustomerRatingPanel({ orderId }: { orderId: string }) {
  const [rating, setRating] = useState<Rating | null>(null);
  const [stars, setStars] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/commerce/orders/${orderId}`, { cache: "no-store" }).then(r => r.json()).then(d => { if (alive && d.customerRating) setRating(d.customerRating); }).catch(() => {});
    return () => { alive = false; };
  }, [orderId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!stars || busy) return;
    setBusy(true); setNote(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "rate_customer", rating: stars, tags: picked, comment: comment.trim() || null }) });
      const data = await response.json();
      if (!response.ok) { setNote({ tone: "error", text: data.message || "Puan kaydedilemedi." }); return; }
      setRating(r => (r ? { ...r, rated: true, can_rate: false } : r)); setNote({ tone: "ok", text: "Teşekkürler, puanın kaydedildi." });
    } catch { setNote({ tone: "error", text: "Bağlantı kurulamadı." }); } finally { setBusy(false); }
  }

  if (!rating) return null;
  return (
    <section className="commerce-panel" aria-labelledby="customer-rating-title">
      <h2 id="customer-rating-title">Müşteri puanı</h2>
      <p className="commerce-help">{rating.average != null ? `${String(rating.average).replace(".", ",")} / 5 · ${rating.count} değerlendirme` : rating.count ? `${rating.count} değerlendirme (ortalama 3 puandan sonra görünür)` : "Yeni müşteri"}</p>
      {rating.can_rate ? (
        <form onSubmit={submit} className="grid gap-3">
          <div role="radiogroup" aria-label="Müşteriye puan ver" className="flex gap-1">
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} yıldız`} onClick={() => setStars(n)} className="p-1">
                <Star size={28} fill={n <= stars ? "var(--fuwu-warning, #f5a623)" : "none"} color={n <= stars ? "var(--fuwu-warning, #f5a623)" : "currentColor"} aria-hidden />
              </button>
            ))}
          </div>
          {stars > 0 && <div className="flex flex-wrap gap-2">{tags.filter(([key]) => (stars >= 4 ? !["gec_kaldi", "adres_yanlis", "iletisim_zor", "kaba"].includes(key) : true)).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={picked.includes(key)} onClick={() => setPicked(p => (p.includes(key) ? p.filter(x => x !== key) : p.length < 5 ? [...p, key] : p))} className={picked.includes(key) ? "commerce-button" : "commerce-secondary"}>{label}</button>
          ))}</div>}
          {stars > 0 && <label className="commerce-field">Not (isteğe bağlı, yalnızca FUWU görür)<textarea maxLength={500} rows={2} value={comment} onChange={e => setComment(e.target.value)} /></label>}
          <button className="commerce-button" disabled={!stars || busy}>Puanı gönder</button>
        </form>
      ) : rating.rated ? <p className="commerce-notice">Bu siparişte müşteriyi puanladın.</p> : null}
      {note && <p role={note.tone === "error" ? "alert" : "status"} className={note.tone === "error" ? "commerce-error" : "commerce-notice"}>{note.text}</p>}
    </section>
  );
}
