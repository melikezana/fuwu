"use client";
import { useCallback, useEffect, useState } from "react";
import { Camera, ShieldCheck, Trash2 } from "lucide-react";
import { shrinkImageToDataUrl } from "@/lib/browser/shrink-image";
import type { CommerceOrder } from "@/lib/commerce/types";
import { HandoverRecord } from "./HandoverRecord";

type Phase = "start" | "finish";
type Photo = { id: string; phase: Phase; url: string | null; created_at: string; mine: boolean };
type Log = {
  role: "customer" | "provider" | "crew";
  consent: { given: boolean; at: string | null; revoked: boolean };
  note: { text: string | null; at: string | null };
  photos: Photo[];
  limits: { perPhase: number; noteMax: number; retentionDays: number };
};

const ACTIVE = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];
const errorText: Record<string, string> = {
  consent_required: "Müşteri henüz fotoğraf izni vermedi.",
  phase_full: "Bu aşama için 2 fotoğraf sınırına ulaşıldı.",
  phase_closed: "Başlangıç fotoğrafı artık eklenemez; bitiş fotoğrafı ekle.",
  image_invalid: "Fotoğraf okunamadı; JPEG, PNG ya da WebP olmalı.",
  image_processing_failed: "Fotoğraf işlenemedi; başka bir kare dene.",
  note_invalid: "Not 3–140 karakter arası tek cümle olmalı.",
  forbidden: "Bu işlem için yetkin yok.",
  rate_limited: "Çok hızlı denedin; biraz bekle.",
};

async function fetchLog(orderId: string, signal?: AbortSignal): Promise<Log | null> {
  try {
    const response = await fetch(`/api/commerce/orders/${orderId}/photos`, { cache: "no-store", signal });
    return response.ok ? ((await response.json()) as Log) : null;
  } catch { return null; } // ağ yok: panel sessiz kalır
}

/**
 * İş fotoğrafları: usta başlarken 2, bitirince 2 fotoğraf + tek cümle not; müşteri bitişte görüp hizmeti onaylar.
 * KVKK: müşteri önce bilgilendirilir ve izin verir; izin yoksa usta çekemez. Fotoğraflar 30 gün sonra silinir.
 * Bileşen yalnızca sipariş sayfasında (OrderAssurance altında) görünür; readOnly ya da iptal/iade durumlarında çizilmez.
 */
export function OrderWorkPhotos({ order, isProvider, readOnly, onChange }: { order: CommerceOrder; isProvider: boolean; readOnly: boolean; onChange?: (log: { finishCount: number; note: string | null }) => void }) {
  const [log, setLog] = useState<Log | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [info, setInfo] = useState("");
  const [note, setNote] = useState("");
  const visible = !readOnly && (ACTIVE.includes(order.status) || order.status === "COMPLETED");

  const apply = useCallback((data: Log) => {
    setLog(data);
    setNote(current => current || data.note.text || "");
    onChange?.({ finishCount: data.photos.filter(p => p.phase === "finish").length, note: data.note.text });
  }, [onChange]);

  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    fetchLog(order.id, controller.signal).then(data => { if (data && !controller.signal.aborted) apply(data); });
    return () => controller.abort();
  }, [visible, apply, order.id, order.status, order.service_completed_at]);

  async function post(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true); setError(""); setInfo("");
    try {
      const response = await fetch(`/api/commerce/orders/${order.id}/photos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setError(errorText[data.error] || "İşlem tamamlanamadı; tekrar dene."); return false; }
      const fresh = await fetchLog(order.id);
      if (fresh) apply(fresh);
      return true;
    } catch { setError("Bağlantı kurulamadı; tekrar dene."); return false; } finally { setBusy(false); }
  }

  async function pick(phase: Phase, file: File) {
    setBusy(true); setError("");
    let dataUrl = "";
    try { dataUrl = await shrinkImageToDataUrl(file, 1280, 0.82); } catch { setError(errorText.image_invalid); setBusy(false); return; }
    if (await post({ action: "photo", phase, photo: dataUrl })) setInfo(phase === "start" ? "Başlangıç fotoğrafı eklendi." : "Bitiş fotoğrafı eklendi.");
  }

  if (!visible || !log) return null;
  const worker = isProvider || log.role === "crew";
  const start = log.photos.filter(p => p.phase === "start"), finish = log.photos.filter(p => p.phase === "finish");
  const inProgress = order.status === "IN_PROGRESS";
  const startOpen = inProgress && !order.service_completed_at && start.length < log.limits.perPhase;
  const finishOpen = inProgress && finish.length < log.limits.perPhase;

  const gallery = (items: Photo[], label: string) => items.length ? (
    <ul className="order-work-gallery" aria-label={label}>
      {items.map(p => <li key={p.id}>
        {/* Kısa süreli imzalı bağlantı; next/image bu alan adını optimize etmez. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer"><img src={p.url} alt={`${label} ${items.indexOf(p) + 1}`} width={96} height={96} loading="lazy" /></a> : <span className="order-work-missing">Fotoğraf yüklenemedi</span>}
        {worker && p.mine && inProgress && <button type="button" className="commerce-text-link" disabled={busy} onClick={() => void post({ action: "remove_photo", photoId: p.id })}><Trash2 size={14} aria-hidden /> Kaldır</button>}
      </li>)}
    </ul>
  ) : null;

  const capture = (phase: Phase, text: string) => (
    <label className="commerce-secondary order-work-capture"><Camera size={16} aria-hidden /> {text}
      <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void pick(phase, file); }} />
    </label>
  );

  return <><section className="commerce-panel order-work" aria-labelledby="order-work-title">
    <h2 id="order-work-title"><Camera size={18} aria-hidden /> İş fotoğrafları</h2>

    {!worker && <>
      {log.consent.given ? <>
        <p className="commerce-notice" role="status"><ShieldCheck size={18} aria-hidden /> Fotoğraf izni verdin. Usta başlarken ve bitirince en fazla 2&apos;şer fotoğraf çeker; yalnızca sen ve usta görür, {log.limits.retentionDays} gün sonra silinir.</p>
        {inProgress && <button type="button" className="commerce-text-link" disabled={busy} onClick={() => { if (window.confirm("İzni geri alırsan çekilen fotoğraflar hemen silinir. Devam edilsin mi?")) void post({ action: "revoke" }); }}>İzni geri al</button>}
      </> : <>
        <p>Usta, işin öncesini ve sonrasını belgelemek için <strong>başlarken 2, bitirince 2 fotoğraf</strong> çekebilir ve tek cümle not yazar. Bitişte fotoğrafları sen görür, hizmeti ondan sonra onaylarsın.</p>
        <details className="commerce-fallback">
          <summary>Fotoğraflar nasıl korunur? (KVKK aydınlatma)</summary>
          <ul className="commerce-help-list">
            <li>Fotoğraflar evinin içinden olduğu için kişisel veri sayılır; yalnızca sen izin verirsen çekilir.</li>
            <li>Amaç: yapılan işin öncesi/sonrasını belgelemek ve anlaşmazlıkta iki tarafı korumak. Başka amaçla kullanılmaz, reklamda gösterilmez.</li>
            <li>Yalnızca sen, bu işin ustası ve gerektiğinde FUWU destek ekibi görür. Konum ve cihaz bilgisi (EXIF) sunucuda silinir.</li>
            <li>Fotoğraflar {log.limits.retentionDays} gün sonra kendiliğinden silinir. İzni istediğin an geri alabilirsin; o anda hepsi silinir.</li>
            <li>Veri sorumlusu FUWU&apos;dur; haklarını <a href="/kvkk">KVKK aydınlatma metni</a>nde bulursun.</li>
          </ul>
        </details>
        {ACTIVE.includes(order.status) && !log.consent.revoked && <button type="button" className="commerce-button" disabled={busy} onClick={() => void post({ action: "consent" })}>Okudum, fotoğraf çekilmesine izin veriyorum</button>}
        {log.consent.revoked && <p className="commerce-help">İzni geri aldın; fotoğraflar silindi.{inProgress && " İstersen yeniden izin verebilirsin."}</p>}
        {log.consent.revoked && inProgress && <button type="button" className="commerce-secondary" disabled={busy} onClick={() => void post({ action: "consent" })}>Yeniden izin ver</button>}
      </>}
    </>}

    {worker && !log.consent.given && <p className="commerce-help"><ShieldCheck size={14} aria-hidden /> Müşteri henüz fotoğraf izni vermedi. İzin verince burada &quot;Fotoğraf çek&quot; düğmesi açılır; izin olmadan evin içini fotoğraflama.</p>}

    {(log.consent.given || log.photos.length > 0) && <>
      <h3>Başlangıç ({start.length}/{log.limits.perPhase})</h3>
      {gallery(start, "Başlangıç fotoğrafı")}
      {worker && log.consent.given && startOpen && capture("start", start.length ? "İkinci başlangıç fotoğrafı" : "Başlangıç fotoğrafı çek")}
      {!start.length && !startOpen && <p className="commerce-help">Başlangıç fotoğrafı yok.</p>}

      <h3>Bitiş ({finish.length}/{log.limits.perPhase})</h3>
      {gallery(finish, "Bitiş fotoğrafı")}
      {worker && log.consent.given && finishOpen && capture("finish", finish.length ? "İkinci bitiş fotoğrafı" : "Bitiş fotoğrafı çek")}
      {!finish.length && !finishOpen && <p className="commerce-help">Bitiş fotoğrafı yok.</p>}

      <h3>Ustanın notu</h3>
      {worker && inProgress ? <form className="order-work-note" onSubmit={event => { event.preventDefault(); void post({ action: "note", text: note }).then(ok => { if (ok) setInfo("Not kaydedildi."); }); }}>
        <label className="commerce-field">Tek cümle, ne yapıldı?<input value={note} onChange={event => setNote(event.target.value)} maxLength={log.limits.noteMax} placeholder="Örn. Batarya değişti, sızıntı testi yapıldı" required minLength={3} /></label>
        <div className="order-work-note-row"><small>{note.length}/{log.limits.noteMax}</small><button type="submit" className="commerce-secondary" disabled={busy || note.trim().length < 3}>Notu kaydet</button></div>
      </form> : <p className="order-work-note-text">{log.note.text ? <q>{log.note.text}</q> : "Henüz not yazılmadı."}</p>}
    </>}

    {!worker && log.consent.given && order.service_completed_at && inProgress && <p className="commerce-notice" role="status">Fotoğrafları ve notu kontrol et; her şey tamamsa yukarıdaki <strong>Hizmeti Onayla</strong> düğmesiyle işi kapat. Eksik varsa önce ustayla konuş ya da destek iste.</p>}
    {worker && inProgress && log.consent.given && !order.service_completed_at && <p className="commerce-help">İşi bitirmeden önce bitiş fotoğraflarını çek ve notu kaydet; müşteri bunları görüp onaylar.</p>}

    {info && <p role="status" className="commerce-notice">{info}</p>}
    {error && <p role="alert" className="commerce-error">{error}</p>}
  </section>
  <HandoverRecord order={order} note={log.note.text} startPhotos={start.length} finishPhotos={finish.length} consentGiven={log.consent.given && !log.consent.revoked} isProvider={worker} />
  </>;
}
