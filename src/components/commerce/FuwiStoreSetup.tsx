"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Mic, Sparkles, Square, X } from "lucide-react";
import { commerceError } from "@/lib/commerce/display";
import { useSpeechDictation } from "@/lib/hooks/useSpeechDictation";
import { useHydrated } from "@/lib/useHydrated";
import type { Availability, CatalogService, Offering, TimeOff } from "@/lib/commerce/types";
import type { DraftHours, DraftItem, StoreDraft } from "@/services/ai/store-assist";

const shortDay = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const longDay = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const weekOrder = [1, 2, 3, 4, 5, 6, 0];
const maxChars = 1500;
const join = (start: string, spoken: string) => `${start}${start && !/\s$/.test(start) ? " " : ""}${spoken}`.slice(0, maxChars);

type Item = DraftItem & { priceText: string };

/** "Pzt–Cum 09:00–18:00 · Cmt 10:00–15:00 · Pazar kapalı" */
function hoursSummary(hours: DraftHours[], closed: number[]) {
  const groups: Array<{ days: number[]; range: string }> = [];
  for (const weekday of weekOrder) {
    const row = hours.find(h => h.weekday === weekday);
    if (!row) continue;
    const range = `${row.starts_at}–${row.ends_at}`;
    const last = groups.at(-1);
    if (last && last.range === range && weekOrder.indexOf(last.days.at(-1) ?? -1) === weekOrder.indexOf(weekday) - 1) last.days.push(weekday);
    else groups.push({ days: [weekday], range });
  }
  const parts = groups.map(g => `${g.days.length > 2 ? `${shortDay[g.days[0]]}–${shortDay[g.days.at(-1) ?? 0]}` : g.days.map(d => shortDay[d]).join(", ")} ${g.range}`);
  return [...parts, ...closed.map(d => `${longDay[d]} kapalı`)].join(" · ");
}

const key = (serviceId: string, variantId: string | null) => `${serviceId}|${variantId ?? ""}`;

/**
 * Fuwi ile mağazanı kur: usta anlatır, Fuwi formu doldurur; usta görür, düzeltir, onaylar.
 * Kayıt mevcut mağaza akışından geçer; mevcut hizmetler, izin günleri ve söylenmeyen günlerin
 * saatleri korunur. Hiçbir şey onaysız kaydedilmez.
 */
export function FuwiStoreSetup({ providerId, services, offerings, hours, daysOff, districts }: { providerId: string; services: CatalogService[]; offerings: Offering[]; hours: Availability[]; daysOff: TimeOff[]; districts: { id: string; name: string }[] }) {
  const ready = useHydrated();
  const router = useRouter();
  const [open, setOpen] = useState(!offerings.length);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<StoreDraft | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const inFlight = useRef(false);
  const base = useRef("");
  const onInterim = useCallback((spoken: string) => setText(join(base.current, spoken)), []);
  const onFinal = useCallback((spoken: string) => setText(join(base.current, spoken)), []);
  const dictation = useSpeechDictation(onFinal, onInterim);
  const districtName = (id: string) => districts.find(d => d.id === id)?.name ?? "";

  async function prepare() {
    if (!ready || inFlight.current || text.trim().length < 4) return;
    inFlight.current = true; setBusy(true); setMessage(""); setSuccess(false);
    try {
      const response = await fetch("/api/provider/store-assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.trim() }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.draft) throw new Error(data.message || commerceError(data.error || ""));
      const next = data.draft as StoreDraft;
      if (!next.items.length && !next.district_ids.length && !next.hours.length && !next.closed_weekdays.length) {
        setDraft(null);
        setMessage("Anlattığından bir hizmet çıkaramadım. Hizmet adını ve fiyatını yaz: \"Musluk montajı 750 TL\" gibi.");
        return;
      }
      setDraft(next);
      setItems(next.items.map(item => ({ ...item, priceText: item.price ? String(item.price) : "" })));
    } catch (e) { setMessage(e instanceof Error ? e.message : "Taslak hazırlanamadı."); } finally { inFlight.current = false; setBusy(false); }
  }

  async function post(body: Record<string, unknown>) {
    const response = await fetch("/api/commerce/store", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || commerceError(data.error || ""));
  }

  async function confirm() {
    if (!draft || !ready || inFlight.current) return;
    const priced = items.map(item => ({ ...item, price: Number(item.priceText.replace(",", ".")) })).filter(item => Number.isFinite(item.price) && item.price >= 1 && item.price <= 1_000_000);
    const areas = [...new Set([...offerings.flatMap(o => o.district_ids), ...draft.district_ids])];
    if (priced.length && !areas.length) { setMessage("Hangi ilçelerde çalıştığını da yaz: \"Kadıköy, Üsküdar\" ya da \"Anadolu yakası\" gibi."); return; }
    const touchesStore = priced.length > 0 || draft.district_ids.some(id => !offerings.some(o => o.district_ids.includes(id)));
    const touchesCalendar = draft.hours.length > 0 || draft.closed_weekdays.length > 0;
    if (!touchesStore && !touchesCalendar) { setMessage("Kaydedilecek fiyat bulunamadı. Hizmetlerin için fiyat yaz."); return; }
    inFlight.current = true; setBusy(true); setMessage(""); setSuccess(false);
    try {
      if (touchesStore) {
        const scope = (serviceId: string) => services.find(s => s.id === serviceId)?.scope ?? "";
        const merged = new Map(offerings.map(o => [key(o.service_id, o.variant_id), { service_id: o.service_id, variant_id: o.variant_id, price_minor: o.price_minor, duration_minutes: o.duration_minutes, district_ids: areas, is_active: o.is_active, scope: o.scope || scope(o.service_id) }]));
        for (const item of priced) {
          const existing = merged.get(key(item.service_id, item.variant_id));
          merged.set(key(item.service_id, item.variant_id), { service_id: item.service_id, variant_id: item.variant_id, price_minor: Math.round(item.price * 100), duration_minutes: item.duration ?? existing?.duration_minutes ?? 60, district_ids: areas, is_active: true, scope: existing?.scope || scope(item.service_id) });
        }
        await post({ providerId, mode: "store", offerings: [...merged.values()].slice(0, 100), hours: [], daysOff: [] });
      }
      if (touchesCalendar) {
        const replaced = new Set([...draft.hours.map(h => h.weekday), ...draft.closed_weekdays]);
        const schedule = [...hours.filter(h => !replaced.has(h.weekday)).map(h => ({ weekday: h.weekday, starts_at: h.starts_at.slice(0, 5), ends_at: h.ends_at.slice(0, 5) })), ...draft.hours].sort((a, b) => a.weekday - b.weekday);
        await post({ providerId, mode: "calendar", offerings: [], hours: schedule, daysOff: daysOff.map(d => d.day) });
      }
      setSuccess(true); setDraft(null); setItems([]); setText("");
      setMessage("Mağazan güncellendi. Aşağıdan her şeyi düzenleyebilirsin. Yayın için admin incelemesi gerekiyor.");
      router.refresh();
    } catch (e) { setMessage(e instanceof Error ? e.message : "Kaydedilemedi."); } finally { inFlight.current = false; setBusy(false); }
  }

  const pricedCount = items.filter(item => Number(item.priceText.replace(",", ".")) >= 1).length;
  const areaNames = draft ? draft.district_ids.map(districtName).filter(Boolean) : [];

  return (
    <section className="commerce-panel" aria-labelledby="fuwi-store-title">
      <h2 id="fuwi-store-title"><Sparkles size={21} aria-hidden /> Fuwi ile mağazanı kur</h2>
      {!open ? (
        <>
          <p className="commerce-help">Fiyat, ilçe ya da saat değişikliğini tek cümleyle anlat; Fuwi formu senin için güncellesin.</p>
          <button type="button" className="commerce-secondary" onClick={() => setOpen(true)}>Fuwi ile güncelle</button>
        </>
      ) : (
        <>
          <p className="commerce-help">Hizmetlerini, fiyatlarını, çalıştığın ilçeleri ve saatlerini kendi cümlelerinle yaz ya da söyle. Fuwi taslağı hazırlar; onaylamadan hiçbir şey kaydedilmez.</p>
          <label className="commerce-field">
            <span>Ne iş yapıyorsun, kaça, nerede, ne zaman?</span>
            <textarea rows={4} maxLength={maxChars} value={text} disabled={!ready || busy} onChange={e => { setText(e.target.value); setSuccess(false); }} placeholder={dictation.listening ? "Dinliyorum…" : "Örn: Musluk montajı 750 TL, kapı açma 1.000 TL. Kadıköy, Üsküdar, Ataşehir. Hafta içi 9-18, cumartesi 10-15, pazar kapalı."} />
          </label>
          {dictation.error && <p className="commerce-error" role="alert">{dictation.error}</p>}
          <span aria-live="polite" className="sr-only">{dictation.listening ? "Mikrofon açık, dinleniyor." : ""}</span>
          <div className="fuwi-store-actions">
            {dictation.supported && (
              <button type="button" className="commerce-secondary" disabled={busy || dictation.transcribing} aria-label={dictation.listening ? "Sesle yazmayı durdur" : "Sesle anlat"} onClick={() => { if (dictation.listening) dictation.stop(); else { base.current = text; dictation.start(); } }}>
                {dictation.listening ? <Square size={17} aria-hidden /> : <Mic size={17} aria-hidden />} {dictation.listening ? "Durdur" : dictation.transcribing ? "Yazıya çevriliyor…" : "Sesle anlat"}
              </button>
            )}
            <button type="button" className="commerce-button" disabled={!ready || busy || text.trim().length < 4} onClick={prepare}>{busy && !draft ? "Fuwi hazırlıyor…" : "Taslağı hazırla"}</button>
          </div>
        </>
      )}

      {draft && (
        <div className="commerce-store-draft" aria-live="polite">
          <h3>{items.length} hizmet{areaNames.length ? ` · ${areaNames.slice(0, 3).join(", ")}${areaNames.length > 3 ? ` +${areaNames.length - 3}` : ""}` : ""}{items.length ? ` · ${pricedCount}/${items.length} hazır` : ""}</h3>
          {items.map((item, index) => (
            <div className="fuwi-store-item" key={key(item.service_id, item.variant_id)}>
              <label className="commerce-field">
                <span>{item.label}{item.duration ? ` · ${item.duration} dk` : ""}</span>
                <input type="number" inputMode="decimal" min="1" max="1000000" step="0.01" value={item.priceText} placeholder="Fiyat (TL)" aria-label={`${item.label} fiyatı (TL)`} onChange={e => setItems(rows => rows.map((row, i) => i === index ? { ...row, priceText: e.target.value } : row))} />
              </label>
              <button type="button" className="commerce-secondary" aria-label={`${item.label} taslaktan çıkar`} onClick={() => setItems(rows => rows.filter((_, i) => i !== index))}><X size={16} aria-hidden /></button>
            </div>
          ))}
          {items.some(item => !item.priceText) && <p className="commerce-help">Fiyatı boş kalan hizmet kaydedilmez. Fiyatı sen belirlersin; Fuwi tahmin etmez.</p>}
          {areaNames.length > 0 && <p className="commerce-help">Bölgeler: {areaNames.join(", ")}</p>}
          {(draft.hours.length > 0 || draft.closed_weekdays.length > 0) && <p className="commerce-help">Çalışma saatleri: {hoursSummary(draft.hours, draft.closed_weekdays)}. Söylemediğin günlerin saatleri değişmez.</p>}
          {draft.unmatched.length > 0 && <p className="commerce-help">Katalogda henüz yok: {draft.unmatched.join(", ")}. Destek ekibine yazarsan eklenmesi için değerlendirilir.</p>}
          {draft.source === "rules" && <p className="commerce-help">Fuwi bu taslağı basit modda hazırladı; eksik ya da yanlış yeri düzeltebilirsin.</p>}
          <div className="fuwi-store-actions">
            <button type="button" className="commerce-button" disabled={busy} onClick={confirm}>{busy ? "Kaydediliyor…" : "Onayla ve kaydet"}</button>
            <button type="button" className="commerce-secondary" disabled={busy} onClick={() => { setDraft(null); setItems([]); }}>Vazgeç</button>
          </div>
        </div>
      )}
      {message && <p role={success ? "status" : "alert"} className={success ? "commerce-notice" : "commerce-error"}>{success && <Check size={18} aria-hidden />}{message}</p>}
    </section>
  );
}
