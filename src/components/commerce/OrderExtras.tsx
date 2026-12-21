"use client";
import { useState } from "react";
import { Camera, Minus, Plus, Sparkles } from "lucide-react";
import { shrinkImageToDataUrl } from "@/lib/browser/shrink-image";
import type { CommerceOrder } from "@/lib/commerce/types";
import { money } from "@/lib/commerce/display";

export type ExtraReviewView = { verdict: "ok" | "high" | "out_of_scope" | "unclear"; customerNote: string; providerNote: string };
export type ExtraChange = { id: string; scope: string; extra_minor: number; status: string; title?: string | null; quantity?: number | null; unit_price_minor?: number | null; photoUrl?: string | null; ai_review?: ExtraReviewView | null; flagged?: boolean };
export type ExtraOption = { id: string; name: string; description?: string | null; price_minor: number; max_quantity: number };

const statusLabel = (status: string, isProvider: boolean) =>
  status === "accepted" ? "Onaylandı" : status === "declined" ? "Onaylanmadı" : isProvider ? "Müşteri onayı bekleniyor" : "Onayını bekliyor";

/**
 * İş sırasında ek iş (Martı TAG'deki "ek durak" gibi). Usta, hizmetin hazır ekstralarından seçer (fiyat katalogda)
 * ya da kendi kalemini yazar (fiyatı kendisi girer). Müşteri onaylamadan tutara eklenmez; onaylanınca toplam anında güncellenir.
 */
export function OrderExtras({ order, isProvider, changes, extrasMinor, options, busy, loaded, send }: {
  order: CommerceOrder;
  isProvider: boolean;
  changes: ExtraChange[];
  extrasMinor: number;
  options: ExtraOption[];
  busy: boolean;
  loaded: boolean;
  send: (body: object) => Promise<boolean | void>;
}) {
  const [mode, setMode] = useState<"" | "catalog" | "custom">("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [title, setTitle] = useState(""), [price, setPrice] = useState(""), [count, setCount] = useState(1), [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null), [photoBusy, setPhotoBusy] = useState(false), [photoError, setPhotoError] = useState("");
  const pending = changes.find(change => change.status === "proposed");
  const canPropose = isProvider && order.status === "IN_PROGRESS" && !order.service_completed_at && !pending;
  if (!changes.length && !canPropose) return null;

  const unitMinor = Math.round(Number(price.replace(",", ".")) * 100);
  const customValid = title.trim().length >= 3 && Number.isSafeInteger(unitMinor) && unitMinor >= 100 && unitMinor <= 5_000_000;
  async function propose(body: object) {
    const ok = await send({ action: "extra", ...body });
    if (ok === false) return; // Hata mesajı panelde kalır; usta düzeltip yeniden gönderir.
    setMode(""); setTitle(""); setPrice(""); setCount(1); setNote(""); setQty({}); setPhoto(null); setPhotoError("");
  }

  return (
    <section className="order-extras" aria-labelledby={`extras-${order.id}`}>
      <h3 id={`extras-${order.id}`}>Ek işler</h3>
      <p className="commerce-help">{isProvider ? "İşte ek bir şey çıkarsa buradan ekle. Müşteri onaylamadan tutara eklenmez." : "Usta ek bir iş önerirse burada görürsün. Onaylamadan tutara eklenmez."}</p>
      {!loaded && <p role="alert" className="commerce-help">Ek iş bilgileri okunamadı. Sayfayı yenile.</p>}
      {changes.length > 0 && (
        <ul className="order-extras-list">
          {changes.map(change => (
            <li key={change.id} data-status={change.status}>
              <div className="order-extras-line">
                <span><strong>{change.title || change.scope}</strong>{(change.quantity ?? 1) > 1 ? ` × ${change.quantity}` : ""}<small>{statusLabel(change.status, isProvider)}</small></span>
                <b>+{money(change.extra_minor)}</b>
              </div>
              {(change.photoUrl || change.ai_review) && (
                <div className={`order-extras-review${change.flagged ? " is-flagged" : ""}`}>
                  {/* İmzalı, kısa ömürlü özel bağlantı: next/image optimize edemez. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {change.photoUrl && <a href={change.photoUrl} target="_blank" rel="noopener noreferrer"><img src={change.photoUrl} alt={`${change.title || "Ek iş"} fotoğrafı`} width={56} height={56} loading="lazy" /></a>}
                  {change.ai_review && <p role={change.flagged ? "alert" : undefined}><Sparkles size={14} aria-hidden /> {isProvider ? change.ai_review.providerNote : change.ai_review.customerNote}</p>}
                </div>
              )}
              {!isProvider && change.status === "proposed" && (
                <div className="order-extras-actions">
                  <button type="button" className="commerce-button" disabled={busy} onClick={() => void send({ action: "scope_change", changeId: change.id, accept: true })}>Onayla · +{money(change.extra_minor)}</button>
                  <button type="button" className="commerce-secondary" disabled={busy} onClick={() => void send({ action: "scope_change", changeId: change.id, accept: false })}>Reddet</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <dl className="order-extras-total">
        <div><dt>Hizmet</dt><dd>{money(order.total_minor)}</dd></div>
        {extrasMinor > 0 && <div><dt>Ek işler</dt><dd>+{money(extrasMinor)}</dd></div>}
        <div className="is-total"><dt>{order.payment_method === "PAY_AT_DOOR" ? "Kapıda ödenecek" : "Toplam"}</dt><dd>{money(order.total_minor + extrasMinor)}</dd></div>
      </dl>
      {canPropose && mode === "" && <button type="button" className="commerce-secondary order-extras-add" onClick={() => setMode(options.length ? "catalog" : "custom")}><Plus size={16} aria-hidden /> Ek iş ekle</button>}
      {canPropose && mode === "catalog" && (
        <div className="order-extras-picker">
          <ul>
            {options.map(option => {
              const n = qty[option.id] ?? 1;
              return (
                <li key={option.id}>
                  <span><strong>{option.name}</strong><small>{money(option.price_minor)}{option.max_quantity > 1 ? " / adet" : ""}</small></span>
                  {option.max_quantity > 1 && (
                    <span className="order-extras-stepper" aria-label={`${option.name} adedi`}>
                      <button type="button" aria-label="Azalt" disabled={n <= 1} onClick={() => setQty(q => ({ ...q, [option.id]: Math.max(1, n - 1) }))}><Minus size={14} aria-hidden /></button>
                      <output>{n}</output>
                      <button type="button" aria-label="Artır" disabled={n >= option.max_quantity} onClick={() => setQty(q => ({ ...q, [option.id]: Math.min(option.max_quantity, n + 1) }))}><Plus size={14} aria-hidden /></button>
                    </span>
                  )}
                  <button type="button" className="commerce-button" disabled={busy} onClick={() => void propose({ addonId: option.id, quantity: n })}>Öner · +{money(option.price_minor * n)}</button>
                </li>
              );
            })}
          </ul>
          <div className="order-extras-links">
            <button type="button" className="commerce-text-link" onClick={() => setMode("custom")}>Listede yok, kendim yazayım</button>
            <button type="button" className="commerce-text-link" onClick={() => setMode("")}>Vazgeç</button>
          </div>
        </div>
      )}
      {canPropose && mode === "custom" && (
        <form className="order-extras-form" onSubmit={event => { event.preventDefault(); if (customValid && !photoBusy) void propose({ title: title.trim(), unitPriceMinor: unitMinor, quantity: count, note: note.trim() || undefined, photo: photo || undefined }); }}>
          <label className="commerce-field">Ne yapılacak?<input value={title} onChange={event => setTitle(event.target.value)} minLength={3} maxLength={80} required placeholder="Örn. Sifon değişimi (parça dahil)" /></label>
          <div className="order-extras-row">
            <label className="commerce-field">Birim fiyat (TL)<input inputMode="decimal" value={price} onChange={event => setPrice(event.target.value)} required placeholder="0" /></label>
            <label className="commerce-field">Adet<input type="number" min={1} max={20} value={count} onChange={event => setCount(Math.min(20, Math.max(1, Number(event.target.value) || 1)))} /></label>
          </div>
          <label className="commerce-field">Not <small>İsteğe bağlı</small><input value={note} onChange={event => setNote(event.target.value)} maxLength={200} placeholder="Örn. Eski sifon çatlak" /></label>
          <div className="order-extras-photo">
            <label className="commerce-secondary"><Camera size={16} aria-hidden /> {photo ? "Fotoğrafı değiştir" : "Arızanın fotoğrafını ekle"}
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={async event => {
                const file = event.target.files?.[0]; event.target.value = "";
                if (!file) return;
                setPhotoBusy(true); setPhotoError("");
                try { setPhoto(await shrinkImageToDataUrl(file, 1280, 0.82)); }
                catch { setPhotoError("Fotoğraf okunamadı; başka bir fotoğraf dene."); }
                finally { setPhotoBusy(false); }
              }} /></label>
            {/* Yerel veri bağlantısı (önizleme) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo} alt="Seçilen ek iş fotoğrafı" width={56} height={56} />}
            {photo && <button type="button" className="commerce-text-link" onClick={() => setPhoto(null)}>Kaldır</button>}
          </div>
          <p className="commerce-help"><Sparkles size={14} aria-hidden /> Fuwi kalemi ve fiyatı kontrol eder; müşteri fotoğrafla birlikte görür. Fotoğraf itirazı azaltır.</p>
          {photoError && <p role="alert" className="commerce-error">{photoError}</p>}
          <button className="commerce-button" disabled={busy || photoBusy || !customValid}>{customValid ? `Müşteri onayına sun · +${money(unitMinor * count)}` : "Müşteri onayına sun"}</button>
          <div className="order-extras-links">
            {options.length > 0 && <button type="button" className="commerce-text-link" onClick={() => setMode("catalog")}>Hazır listeden seç</button>}
            <button type="button" className="commerce-text-link" onClick={() => setMode("")}>Vazgeç</button>
          </div>
        </form>
      )}
    </section>
  );
}
