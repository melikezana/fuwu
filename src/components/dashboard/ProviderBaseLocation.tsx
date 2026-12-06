"use client";
import { useEffect, useState } from "react";
import { LocateFixed, MapPin, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Base = { lat: number; lng: number; updated_at: string } | null;
const date = (value: string) => new Date(value).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

// Ustanın çalışma noktası (dükkân ya da işe çıktığı yer). Müşteri Fuwi'de "1,2 km · ~8 dk" gibi yaklaşık uzaklığı görür;
// nokta müşteriye hiç gösterilmez, uzaklık 100 m'ye yuvarlanır. Yakın ustalar Fuwi'nin sıralamasında öne çıkar.
export function ProviderBaseLocation() {
  const [base, setBase] = useState<Base | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    const db = createSupabaseBrowserClient();
    const request = db ? db.rpc("provider_base_location" as never).then(r => r, () => ({ data: null, error: true })) : Promise.resolve({ data: null, error: true });
    void request.then(({ data, error }) => {
      if (!alive) return;
      setBase(error ? null : ((data as Base) ?? null));
    });
    return () => { alive = false; };
  }, []);

  async function save(point: { lat: number; lng: number } | null) {
    const db = createSupabaseBrowserClient();
    if (!db) return;
    setBusy(true); setMessage(null);
    try {
      const { data, error } = await db.rpc("provider_set_base_location" as never, { p_lat: point?.lat ?? null, p_lng: point?.lng ?? null } as never);
      const result = data as { saved?: boolean; error?: string } | null;
      if (error || result?.error) throw new Error(result?.error === "outside_service_area" ? "Konumun hizmet bölgesi dışında görünüyor." : "Konum kaydedilemedi. Tekrar dene.");
      setBase(point ? { ...point, updated_at: new Date().toISOString() } : null);
      setMessage({ tone: "ok", text: point ? "Çalışma konumun kaydedildi. Müşteriler yalnızca yaklaşık uzaklığı görür." : "Çalışma konumun silindi." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Konum kaydedilemedi." });
    } finally { setBusy(false); }
  }

  function saveHere() {
    if (!navigator.geolocation) { setMessage({ tone: "error", text: "Bu tarayıcı konum paylaşamıyor." }); return; }
    setBusy(true); setMessage(null);
    navigator.geolocation.getCurrentPosition(
      position => { setBusy(false); void save({ lat: position.coords.latitude, lng: position.coords.longitude }); },
      error => { setBusy(false); setMessage({ tone: "error", text: error.code === 1 ? "Konum izni verilmedi. Tarayıcı ayarlarından izin verebilirsin." : "Konum alınamadı. Konum servisini açıp tekrar dene." }); },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  }

  return (
    <section id="calisma-konumu" className="premium-card p-5 sm:p-6" aria-labelledby="base-location-title">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--brand-navy)] text-white"><MapPin size={22} aria-hidden /></span>
        <div>
          <h2 id="base-location-title" className="text-lg font-bold">Çalışma konumun</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Dükkânındayken ya da genelde işe çıktığın yerdeyken kaydet. Fuwi müşteriye sana olan yaklaşık uzaklığı gösterir ve yakın ustaları öne çıkarır. Konumun müşteriye gösterilmez.</p>
        </div>
      </div>
      <p className="mt-4 text-sm" aria-live="polite">
        {base === undefined ? "Yükleniyor…" : base ? `Kayıtlı · ${date(base.updated_at)}` : "Henüz kayıtlı değil. Kaydedene kadar uzaklık, ana ilçenin merkezinden yaklaşık hesaplanır."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="commerce-button" onClick={saveHere} disabled={busy}><LocateFixed size={18} aria-hidden /> {busy ? "Bekleniyor…" : base ? "Şu anki konumumla güncelle" : "Şu anki konumumu kaydet"}</button>
        {base && <button type="button" className="commerce-secondary" onClick={() => void save(null)} disabled={busy}><Trash2 size={16} aria-hidden /> Sil</button>}
      </div>
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`mt-3 ${message.tone === "error" ? "commerce-error" : "commerce-notice"}`}>{message.text}</p>}
    </section>
  );
}
