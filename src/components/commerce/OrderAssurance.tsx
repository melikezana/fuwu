"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CommerceOrder } from "@/lib/commerce/types";
import { appointment, money } from "@/lib/commerce/display";
import { PresencePanel, shareLocationNow, type Presence } from "./PresencePanel";
import { CopyText } from "@/components/trust/CopyText";
import { OrderExtras, type ExtraChange, type ExtraOption } from "./OrderExtras";

// Kapı kodu yalnızca bir kez gösterilir (sunucu kodun kendisini saklamaz). Sayfa yenilenince kaybolmasın diye
// süresi bitene kadar bu cihazda tutulur; kod 15 dakika geçerli ve tek kullanımlıktır.
const codeKey = (id: string) => `fuwu.doorCode.${id}`;
function savedCode(id: string) {
 try { const v = JSON.parse(window.localStorage.getItem(codeKey(id)) || "null"); return v && /^\d{6}$/.test(v.code) && Date.parse(v.expires) > Date.now() ? (v as { code: string; expires: string }) : null; } catch { return null; }
}
export function OrderAssurance({ order, isProvider, readOnly }: { order: CommerceOrder; isProvider: boolean; readOnly: boolean }) {
 const router = useRouter();
 const [code, setCode] = useState(""), [expires, setExpires] = useState(""), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [reason, setReason] = useState(""), [kind, setKind] = useState("complaint");
 const [changes, setChanges] = useState<ExtraChange[]>([]);
 const [extrasMinor, setExtrasMinor] = useState(0), [extraOptions, setExtraOptions] = useState<ExtraOption[]>([]);
 const [photo, setPhoto] = useState<string | null>(null), [loaded, setLoaded] = useState(false);
 const [transfer, setTransfer] = useState<{ iban: string; holder: string } | null>(null);
 async function load() { try { const response = await fetch(`/api/commerce/orders/${order.id}`, { cache: "no-store" }); const data = await response.json(); if (response.ok && Array.isArray(data.changes)) { setChanges(data.changes); setExtrasMinor(Number(data.extrasMinor) || 0); setExtraOptions(Array.isArray(data.extraOptions) ? data.extraOptions : []); setPhoto(data.provider?.profile_image_url || null); setTransfer(data.transfer && typeof data.transfer.iban === "string" ? data.transfer : null); setLoaded(true); } } catch { setLoaded(false); } }
 useEffect(() => {
  if (isProvider || readOnly) return;
  if (!["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status)) { try { window.localStorage.removeItem(codeKey(order.id)); } catch { /* depolama kapalı */ } return; }
  const saved = savedCode(order.id);
  if (saved) { const t = setTimeout(() => { setCode(saved.code); setExpires(saved.expires); }, 0); return () => clearTimeout(t); }
 }, [isProvider, readOnly, order.id, order.status]);
 useEffect(() => {
  if (readOnly) return;
  const controller = new AbortController();
  fetch(`/api/commerce/orders/${order.id}`, { cache: "no-store", signal: controller.signal }).then(async response => {
   const data = await response.json();
   if (controller.signal.aborted) return;
   if (response.ok && Array.isArray(data.changes)) { setChanges(data.changes); setExtrasMinor(Number(data.extrasMinor) || 0); setExtraOptions(Array.isArray(data.extraOptions) ? data.extraOptions : []); setPhoto(data.provider?.profile_image_url || null); setTransfer(data.transfer && typeof data.transfer.iban === "string" ? data.transfer : null); setLoaded(true); } else setLoaded(false);
  }).catch(() => { if (!controller.signal.aborted) setLoaded(false); });
  return () => controller.abort();
 }, [order.id, order.status, readOnly]);
 async function send(body: object): Promise<boolean> {
  if (busy) return false; setBusy(true); setMessage("");
  try { const response = await fetch(`/api/commerce/orders/${order.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const data = await response.json();
   if (!response.ok) {
    setMessage("action" in body && body.action === "service_code" && data.error === "code_locked" && !code
     ? "Kod bu sipariş için az önce oluşturuldu. Bu cihazda görünmüyorsa süresi dolunca (en geç 15 dakika) yeni kod oluşturabilirsin."
     : data.message || "İşlem tamamlanamadı.");
    return false;
   }
   if (data.code && /^\d{6}$/.test(data.code)) { setCode(data.code); setExpires(data.expires_at); try { window.localStorage.setItem(codeKey(order.id), JSON.stringify({ code: data.code, expires: data.expires_at })); } catch { /* depolama kapalı */ } } else { setMessage(data.caseNo ? `Kaydın alındı. Vaka numaran: ${data.caseNo}. Ekibimiz 24 saat içinde döner; yazışırken bu numarayı belirt.` : "İşlemin kaydedildi."); await load(); router.refresh(); }
   return true;
  } catch { setMessage("Bağlantı kurulamadı. Yeniden dene."); return false; } finally { setBusy(false); }
 }
 // Müşteri: iki taraf yan yana gelince kapı kodu kendiliğinden belirir (Martı TAG kalıbı).
 const asked = useRef(false);
 const onPresence = useCallback((presence: Presence) => {
  if (isProvider || !presence.near || code || asked.current || !["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status)) return;
  asked.current = true; void send({ action: "service_code" });
 }, [isProvider, code, order.status]); // eslint-disable-line react-hooks/exhaustive-deps
 if (readOnly) return null;
 return <section className="commerce-panel trust-file"><h2>FUWU Güvence</h2><p>Doğru usta. Doğru hizmet. Kontrol sende.</p>
 {photo ? <Image src={photo} alt={`${order.provider_name} profil fotoğrafı`} width={80} height={80} className="rounded-full" /> : <p className="commerce-help">Profil fotoğrafı görüntülenemiyor.</p>}
 <p>Randevudaki usta: <Link href={`/providers/${order.provider_id}`}>{order.provider_name}</Link>.{!isProvider && " Fotoğraftaki kişi değilse kodu söyleme."}</p>
 <PresencePanel orderId={order.id} status={order.status} isProvider={isProvider} onPresence={onPresence} />
 {!isProvider && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status) && <div className="commerce-code"><h3>Kapı kodu</h3>{code ? <><strong aria-label="Kapı kodun">{code}</strong><p>{appointment(expires)} saatine kadar geçerli.</p></> : <p>Usta yanına gelince kod burada belirir.</p>}<button className="commerce-secondary" disabled={busy} onClick={() => send({ action: "service_code" })}>{code ? "Yeni kod oluştur" : "Kodu şimdi göster"}</button>
  {!code && <details className="commerce-fallback"><summary>Konum çalışmıyor mu?</summary><p className="commerce-help">Usta kapındaysa ve fotoğraftaki kişiyse kodu buradan aç. Kodu yalnızca yanındaki ustaya söyle.</p><button type="button" className="commerce-secondary" disabled={busy} onClick={() => { if (window.confirm("Usta şu anda yanında mı? Kodu yalnızca kapındaki ustaya söyle.")) void send({ action: "attest_arrival" }); }}>Usta yanımda, kodu göster</button></details>}</div>}
 {order.arrival_verified_at && <p className="commerce-notice">Kapı kodu doğrulandı.</p>}
 {!isProvider && order.payment_method === "PAY_AT_DOOR" && order.status === "IN_PROGRESS" && <div className="commerce-code commerce-transfer"><h3>Ödeme: {money(order.total_minor + extrasMinor)}</h3><p>İş bitince nakit ya da IBAN{extrasMinor > 0 ? " · onayladığın ek işler dahil" : ""}. İş bitmeden ödeme yapma.</p>{transfer ? <dl><div><dt>Alıcı</dt><dd>{transfer.holder}</dd></div><div><dt>IBAN</dt><dd><code>{transfer.iban.replace(/(.{4})/g, "$1 ").trim()}</code></dd></div><div><dt>Açıklama</dt><dd>FUWU {order.id.slice(0, 8).toUpperCase()}</dd></div><CopyText text={transfer.iban} label="IBAN'ı kopyala" /></dl> : <p>Usta IBAN eklememiş; nakit öde ya da IBAN&apos;ını iste.</p>}</div>}
 {order.status === "IN_PROGRESS" && order.service_completed_at && <div><h3>{isProvider ? "Müşteri onayı bekleniyor" : "İş bitti mi?"}</h3><p>{isProvider ? "Müşteri onaylayınca sipariş kapanır." : order.payment_method === "PAY_AT_DOOR" ? `İş tamamsa ${money(order.total_minor + extrasMinor)} öde ve onayla. Sorun varsa ödeme yapma, destek iste.` : "İş tamamsa onayla; sorun varsa destek iste."}{!isProvider && " Onayın, işi kontrol ettiğini teslim kaydına yazar."}</p>{!isProvider && <button className="commerce-button" disabled={busy} onClick={async () => { setBusy(true); await shareLocationNow(order.id); setBusy(false); void send({ status: "COMPLETED" }); }}>{order.payment_method === "PAY_AT_DOOR" ? "Ödedim, Hizmeti Onayla" : "Hizmeti Onayla"}</button>}</div>}
 <OrderExtras order={order} isProvider={isProvider} changes={changes} extrasMinor={extrasMinor} options={extraOptions} busy={busy} loaded={loaded} send={send} />
 <details><summary>{isProvider ? "Destek ve itiraz" : "Sorun Bildir"}</summary><form onSubmit={e => { e.preventDefault(); void send({ action: "report", kind, reason }); }}><label className="commerce-field">Bildirim türü<select value={kind} onChange={e => setKind(e.target.value)}>{[["complaint", "Şikâyet"], ["safety", "Güvenlik olayı"], ["appeal", "Karara / şikâyete itiraz"], ["no_show", "Randevuya gelinmedi"], ["unreachable", "Karşı tarafa ulaşılamıyor"]].map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label><label className="commerce-field">Ne oldu?<textarea required minLength={10} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} rows={3} /></label><button className="commerce-secondary" disabled={busy}>Destek kaydı oluştur</button></form></details>
 {message && <p role="status" className="commerce-notice">{message}</p>}</section>;
}
