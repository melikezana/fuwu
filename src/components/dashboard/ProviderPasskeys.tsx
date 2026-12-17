"use client";
import { useEffect, useRef, useState } from "react";
import { Fingerprint, ScanFace, Smartphone, Trash2 } from "lucide-react";
import { addThisDevice, faceSupported, removeDevice, type FaceDevice } from "@/lib/trust/passkey-client";
import { OpenInBrowserBanner } from "@/components/trust/OpenInBrowserBanner";

const date = (value: string | null) => (value ? new Date(value).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "Henüz kullanılmadı");

// Usta profilindeki Face ID / parmak izi cihazları. Ekip üyeleri (çırak/kalfa) kendi hesabıyla Ekip sayfasından kendi
// telefonunu ekler; usta tüm ekibin cihazlarını görür. İş bir üyeye atanmışsa yalnızca onun cihazıyla işe başlanır.
export function ProviderPasskeys({ crew = false }: { crew?: boolean } = {}) {
  const [devices, setDevices] = useState<FaceDevice[] | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    // Yavaş bağlantıda sayfa tam yüklenmeden yazılan ad kaybolmasın; buton da boşuna kapalı kalmasın.
    const typed = nameInput.current?.value;
    if (typed) setLabel(typed.slice(0, 60));
    faceSupported().then(ok => { if (alive) setSupported(ok); });
    fetch("/api/provider/passkeys", { cache: "no-store" }).then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => {
      if (!alive) return;
      if (ok && Array.isArray(d.devices)) setDevices(d.devices); else { setDevices([]); setMessage({ tone: "error", text: d.message || "Kayıtlı cihazlar okunamadı." }); }
    }).catch(() => { if (alive) { setDevices([]); setMessage({ tone: "error", text: "Kayıtlı cihazlar okunamadı. Bağlantını kontrol et." }); } });
    return () => { alive = false; };
  }, []);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const device = await addThisDevice(label.trim());
      setDevices(list => [...(list ?? []), device]); setLabel("");
      setMessage({ tone: "ok", text: `${device.label} eklendi. Bu telefonla işe başlarken Face ID / parmak izi onayı verebilirsin.` });
    } catch (error) { setMessage({ tone: "error", text: error instanceof Error ? error.message : "Cihaz eklenemedi." }); } finally { setBusy(false); }
  }

  async function remove(device: FaceDevice) {
    if (busy || !window.confirm(`${device.label} kaldırılsın mı? Bu cihazla artık işe başlama onayı verilemez.`)) return;
    setBusy(true); setMessage(null);
    try { await removeDevice(device.id); setDevices(list => (list ?? []).filter(d => d.id !== device.id)); setMessage({ tone: "ok", text: `${device.label} kaldırıldı.` }); }
    catch (error) { setMessage({ tone: "error", text: error instanceof Error ? error.message : "Cihaz kaldırılamadı." }); } finally { setBusy(false); }
  }

  return (
    <section id="face-id" className="premium-card p-5 sm:p-6" aria-labelledby="face-id-title">
      <OpenInBrowserBanner reason="Face ID / parmak izi bu uygulamanın içindeki tarayıcıda açılmaz." />
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--brand-navy)] text-white"><ScanFace size={22} aria-hidden /></span>
        <div>
          <h2 id="face-id-title" className="text-lg font-bold">Face ID ile işe başlama</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{crew ? "Sana atanan işe başlarken kendi telefonunla Face ID veya parmak izi onayı verirsin; başka biri senin yerine başlatamaz." : "Hizmete başlamadan önce kayıtlı telefonlardan biriyle Face ID veya parmak izi onayı istenir. Ekibindeki kişiler kendi telefonlarını Ekip sayfasından ekler; iş birine atanmışsa yalnızca onun telefonu geçerli olur."} Yüz ve parmak izi verisi telefondan çıkmaz; FUWU yalnızca cihazın güvenlik anahtarını saklar.</p>
        </div>
      </div>

      <ul className="mt-5 grid gap-2" aria-live="polite">
        {devices === null ? <li className="text-sm text-[var(--muted)]">Cihazlar yükleniyor…</li>
          : devices.length === 0 ? <li className="rounded-2xl bg-[var(--brand-navy-soft)] p-4 text-sm">Henüz kayıtlı cihaz yok. İşe başlayabilmek için en az bir telefon ekle.</li>
          : devices.map(device => (
            <li key={device.id} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] p-3">
              <Smartphone size={20} aria-hidden className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{device.member && !crew ? `${device.member} · ` : ""}{device.label}</p>
                <p className="text-xs text-[var(--muted)]">Eklendi: {date(device.created_at)} · Son kullanım: {date(device.last_used_at)}</p>
              </div>
              <button type="button" className="commerce-secondary" disabled={busy} onClick={() => remove(device)} aria-label={`${device.label} cihazını kaldır`}><Trash2 size={16} aria-hidden /> Kaldır</button>
            </li>
          ))}
      </ul>

      <form onSubmit={add} className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="commerce-field">Bu telefonun adı<input ref={nameInput} value={label} onChange={e => setLabel(e.target.value.slice(0, 60))} placeholder={crew ? "Örn. iPhone" : "Örn. Mehmet - iPhone"} minLength={2} maxLength={60} required autoComplete="off" /></label>
        <button type="submit" className="commerce-button" disabled={busy || supported === false || label.trim().length < 2}><Fingerprint size={18} aria-hidden /> {busy ? "Bekleniyor…" : "Bu telefonu ekle"}</button>
      </form>
      {supported === false && <p className="commerce-help mt-3">{"Bu tarayıcı Face ID / parmak izi doğrulamasını açamıyor. WhatsApp/Instagram içinden açtıysan bağlantıyı Safari ya da Chrome'a yapıştır; telefonun ekran kilidi açık olmalı. Cihaz ekleyemesen de işe çıkarken e-postana gelen kodla doğrulayabilirsin."}</p>}
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`mt-3 ${message.tone === "error" ? "commerce-error" : "commerce-notice"}`}>{message.text}</p>}
    </section>
  );
}
