"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Banknote, CalendarPlus, Check, Clock3, CreditCard, MapPin, Navigation, PartyPopper, ScanFace, UserRound } from "lucide-react";
import { directionsUrl } from "@/lib/commerce/calendar";
import { appointment, slotTime, commerceError, money, orderLabels, paymentText } from "@/lib/commerce/display";
import type { CommerceOrder, OrderEvent, OrderStatus } from "@/lib/commerce/types";
import type { OrderFinance } from "@/lib/commerce/finance";
import { payoutLabels } from "@/lib/commerce/finance";
import { isOrderOverdue } from "@/lib/commerce/order-state";
import { BookingProgress } from "./BookingProgress";
import { OrderAssurance } from "./OrderAssurance";
import { OrderWorkPhotos } from "./OrderWorkPhotos";
import { OrderContact } from "./OrderContact";
import { CustomerRatingPanel } from "./CustomerRatingPanel";
import { ProviderLiveMap } from "./ProviderLiveMap";
import { LocationGate } from "./LocationGate";
import { SafeVisitShare } from "./SafeVisitShare";
import { shareLocationNow } from "./PresencePanel";
import { currentFaceForOrder, faceSupported, verifyFaceForOrder } from "@/lib/trust/passkey-client";
import { OrderMore } from "@/components/commerce/OrderMore";
import { FaceEmailFallback } from "@/components/commerce/FaceEmailFallback";
import { OpenInBrowserBanner } from "@/components/trust/OpenInBrowserBanner";
import { OrderTrust, type OrderTrustData } from "./OrderTrust";
import { sandboxPaymentUrl } from "@/lib/commerce/payment";
import { classifyJob } from "@/lib/jobs/job-kit";
import { PrepChecklist } from "./PrepChecklist";
import { ProviderJobKit } from "./ProviderJobKit";
import { ProviderBriefPanel } from "./ProviderBriefPanel";
import { buildProviderBrief } from "@/lib/ai/provider-brief";
import { urgentLine } from "@/lib/commerce/urgent";
import { CrewAssign } from "./CrewAssign";
import { CrewDecision, type CrewInfo } from "./CrewDecision";
import { JobBrief } from "./JobBrief";
import { CustomerGuide } from "./CustomerGuide";
import { WebPushToggle } from "./WebPushToggle";

const progress: OrderStatus[] = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS", "COMPLETED"];
export function OrderView({ order, events, isProvider, paymentReady, finance, hasReview = false, reviewEligible = false, rebookHref, rescueHref, readOnly = false, trust = null, placed = false, isCrew = false, crew = null }: { order: CommerceOrder; events: OrderEvent[]; completionCode: string | null; isProvider: boolean; paymentReady: boolean; finance?: OrderFinance | null; hasReview?: boolean; reviewEligible?: boolean; rebookHref?: string; rescueHref?: string; readOnly?: boolean; trust?: OrderTrustData | null; placed?: boolean; isCrew?: boolean; crew?: CrewInfo | { name: string; faceReady: boolean } | null }) {
  const isCustomer = !isProvider && !readOnly;
  // Ekip üyesi usta tarafının saha adımlarını yapar; ücret, komisyon ve hak ediş yalnızca profil sahibine görünür.
  const isOwner = isProvider && !isCrew;
  // Müşteri adresi konumdan seçtiyse ustanın yol tarifi tam noktaya gider (yalnızca aktif siparişte döner).
  const [destination, setDestination] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!isProvider || readOnly || !["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(order.status)) return;
    let alive = true;
    fetch(`/api/commerce/orders/${order.id}`, { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(d => {
      const point = d?.destination;
      if (alive && point && typeof point.lat === "number" && typeof point.lng === "number") setDestination({ lat: point.lat, lng: point.lng });
    }).catch(() => {});
    return () => { alive = false; };
  }, [isProvider, readOnly, order.id, order.status]);
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const codeInput = useRef<HTMLInputElement>(null);
  // Sayfa tam yüklenmeden yazılan kapı kodu kaybolmasın (yavaş mobil bağlantı).
  useEffect(() => { const typed = codeInput.current?.value.replace(/\D/g, "").slice(0, 6); if (typed) setCode(typed); }, []);
  const [reviewed, setReviewed] = useState(hasReview);
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  // Yola çıkmadan ve işe başlamadan önce ustanın Face ID / parmak izi onayı (sunucuda 10 dk geçerli; burada 9 dk sayılır).
  const [face, setFace] = useState<{ device: string; until: number } | null>(null);
  const [faceProblem, setFaceProblem] = useState<{ text: string; missing: boolean } | null>(null);
  useEffect(() => { const initial = setTimeout(() => setNow(Date.now()), 0); const t = setInterval(() => setNow(Date.now()), 1000); return () => { clearTimeout(initial); clearInterval(t); }; }, []);
  useEffect(() => {
    if (["CANCELLED", "PAYMENT_FAILED", "COMPLETED", "REFUNDED"].includes(order.status)) return;
    const t = setInterval(() => router.refresh(), 15000); return () => clearInterval(t);
  }, [router, order.status]);
  const remaining = Math.max(0, Math.ceil((Date.parse(order.expires_at) - (now ?? Date.parse(order.created_at))) / 1000));
  const expired = order.status === "PENDING_PAYMENT" && now !== null && remaining <= 0;
  const status = order.status;
  const jobKind = classifyJob(order.service_name, order.variant_name, order.scope);
  const urgent = urgentLine(order, events, now);
  const providerBrief = isProvider ? buildProviderBrief({ serviceName: order.service_name, variantName: order.variant_name, scope: order.scope }) : null;
  const upcomingJob = ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status);
  const atDoor = order.payment_method === "PAY_AT_DOOR";
  const doorDue = atDoor && order.payment_status === "UNPAID" && ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(status);
  const customerFee = order.customer_fee_minor ?? 0;
  const platformShare = order.commission_minor + customerFee;
  const extras = Array.isArray(order.addons) ? order.addons : [];
  const cancelledAt = [...events].reverse().find(event => event.status === "CANCELLED")?.created_at ?? null;
  async function action(body: object) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/commerce/orders/${order.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) { setMessage(result.message || commerceError(String(result.error))); return false; }
      router.refresh(); return true;
    } catch (e) { setMessage(commerceError(String(e))); return false; } finally { setBusy(false); }
  }
  async function pay() {
    if (busy || expired || !paymentReady) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/commerce/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      window.location.assign(sandboxPaymentUrl(result.paymentPageUrl));
    } catch (e) { setMessage(commerceError(String(e))); setBusy(false); }
  }
  const faceOk = face !== null && now !== null && now < face.until;
  // Onay az önce (ör. başka sekmede ya da telefonda) verildiyse ya da sayfa yenilendiyse sunucudan okunur.
  const faceStep = isProvider && (status === "CONFIRMED" || status === "PROVIDER_ON_THE_WAY") ? status : null;
  // Passkey bu telefon/tarayıcıda yoksa (uygulama-içi tarayıcı, ekran kilidi kapalı) e-posta koduyla yedek yol gösterilir.
  const [faceAvailable, setFaceAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    if (!faceStep) return;
    let alive = true;
    void faceSupported().then(ok => { if (alive) setFaceAvailable(ok); });
    void currentFaceForOrder(order.id).then(result => { if (alive && result) setFace({ device: result.device, until: Date.parse(result.valid_until) - 60_000 }); });
    return () => { alive = false; };
  }, [faceStep, order.id]);
  async function checkFace() {
    if (busy) return;
    setBusy(true); setFaceProblem(null);
    try { const result = await verifyFaceForOrder(order.id); setFace({ device: result.device, until: Date.now() + 9 * 60_000 }); }
    catch (e) { setFaceProblem({ text: e instanceof Error ? e.message : "Face ID doğrulanamadı.", missing: (e as { code?: string }).code === "passkey_missing" }); }
    finally { setBusy(false); }
  }
  // Başlarken ve bitirirken sunucu taze konum ister: önce bu cihazın konumunu gönder, sonra işlemi yap.
  async function providerStep(next: OrderStatus) {
    if (busy) return;
    setBusy(true); await shareLocationNow(order.id); setBusy(false);
    const ok = await action({ status: next, code: next === "IN_PROGRESS" ? code : undefined });
    if (ok && (next === "PROVIDER_ON_THE_WAY" || next === "IN_PROGRESS")) setFace(null);
  }
  const faceBlock = <div className="commerce-code" aria-live="polite"><h3><ScanFace size={18} aria-hidden /> 1. Face ID ile doğrula</h3>{faceOk ? <p role="status">Doğrulandı: {face?.device}. {status === "CONFIRMED" ? "Şimdi yola çıkabilirsin." : "Birkaç dakika içinde kapı kodunu gir."}</p> : <><p className="commerce-help">{status === "CONFIRMED" ? "Yola çıkmadan önce" : "İşe başlamadan önce"} bir kez doğrula.</p>{faceAvailable !== false && <button type="button" className="commerce-button" disabled={busy} onClick={checkFace}><ScanFace size={18} aria-hidden /> Face ID ile doğrula</button>}{faceAvailable === false && <p className="commerce-help" role="status">Bu tarayıcıda Face ID açılamıyor; e-posta koduyla doğrula.</p>}</>}{faceProblem && <p role="alert" className="commerce-error">{faceProblem.text}{faceProblem.missing && <> <Link href={isCrew ? "/ekip#face-id" : "/provider-dashboard/team#face-id"}>Telefonunu ekle</Link></>}</p>}{!faceOk && (faceAvailable === false || faceProblem) && <FaceEmailFallback orderId={order.id} onVerified={result => { setFace({ device: result.device, until: Date.now() + 9 * 60_000 }); setFaceProblem(null); }} />}</div>;
  const next = status === "CONFIRMED" ? "PROVIDER_ON_THE_WAY" : status === "PROVIDER_ON_THE_WAY" ? "IN_PROGRESS" : status === "IN_PROGRESS" ? "COMPLETED" : null;
  return <LocationGate active={isProvider && !readOnly && (status === "PROVIDER_ON_THE_WAY" || status === "IN_PROGRESS")}><div className="commerce-page commerce-order-page">{isProvider && !readOnly && <OpenInBrowserBanner reason="Face ID, canlı konum ve bildirimler bu uygulamanın içindeki tarayıcıda çalışmaz." />}<Link className="commerce-back" href={isCrew ? "/ekip" : isProvider ? "/provider-dashboard/orders" : "/orders"}><ArrowLeft size={17} aria-hidden /> Siparişlere dön</Link><header className="commerce-page-header"><p className="commerce-eyebrow">SİPARİŞ #{order.id.slice(0, 8).toUpperCase()}</p><h1>{orderLabels[status]}</h1><p>{order.service_name} · {order.provider_name}</p></header>{atDoor ? <p className="commerce-help"><Banknote size={16} aria-hidden /> Kapıda ödemeli sipariş · {paymentText(order)}</p> : <p className="commerce-sandbox">Deneme siparişi · Gerçek para alınmaz.</p>}{isCustomer && placed && status === "CONFIRMED" && <section className="commerce-panel order-placed" role="status"><h2><PartyPopper size={20} aria-hidden /> Randevun onaylandı.</h2><p className="commerce-help">{order.provider_name} · {appointment(order.starts_at)}{atDoor ? ` · iş bitince ${money(order.total_minor)}` : ""}. Yola çıkınca haber vereceğiz.</p></section>}{!readOnly && ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(status) && <div className="job-quick-actions"><a className="commerce-secondary" href={`/api/commerce/orders/${order.id}/calendar`}><CalendarPlus size={17} aria-hidden /> Takvime ekle</a>{isProvider && <a className="commerce-secondary" href={directionsUrl(order, destination)} target="_blank" rel="noopener noreferrer"><Navigation size={17} aria-hidden /> Yol tarifi<span className="sr-only"> (yeni sekme)</span></a>}</div>}
    <div className="commerce-booking-layout"><div className="commerce-booking-form"><section className="commerce-panel"><h2>Siparişin hangi aşamada?</h2>{progress.includes(status) ? <ol className="commerce-progress">{progress.map((s, i) => <li key={s} className={progress.indexOf(status) >= i ? "is-done" : ""} aria-current={status === s ? "step" : undefined}><span>{progress.indexOf(status) >= i ? <Check size={17} aria-hidden /> : i + 1}</span><strong>{orderLabels[s]}</strong></li>)}</ol> : <p className="commerce-notice" role="status">{expired ? "Ödeme süren doldu. Randevu saati yeniden satışa açıldı." : orderLabels[status]}</p>}
      {urgent && <p className={urgent.tone === "late" ? "commerce-warning" : "commerce-notice"} role="status"><Clock3 size={19} aria-hidden /> {urgent.text}</p>}
      {now !== null && isOrderOverdue(order, now) && <p className="commerce-warning" role="status">Planlanan bitiş saati geçti. Hizmet tamamlanmadı; siparişin takip ediliyor.</p>}{expired && <p className="commerce-warning" role="status">Ödeme için ayrılan süre doldu. Ödeme sonucu doğrulanıyor; yeni bir randevu seçebilirsin.</p>}{status === "PENDING_PAYMENT" && !expired && <p className="commerce-hold"><Clock3 size={19} aria-hidden /> Randevun {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2,"0")} dakika boyunca ayrıldı.</p>}</section>
      {/* Trendyol Go / Martı TAG gibi: yoldaki ustanın canlı konumu ve kapı kodu en üstte. */}
      {isCustomer && status === "PROVIDER_ON_THE_WAY" && <ProviderLiveMap orderId={order.id} providerName={order.provider_name || "Ustan"} />}
      <section className="commerce-panel"><h2>Randevu bilgileri</h2><dl className="commerce-order-details"><div><dt><UserRound size={18} aria-hidden /> Usta</dt><dd><Link href={`/providers/${order.provider_id}`}>{order.provider_name}</Link></dd></div>{crew && <div><dt><ScanFace size={18} aria-hidden /> Gelecek kişi</dt><dd>{crew.name}<small>{order.provider_name} ekibinden · {"decision" in crew && crew.decision === "pending" ? "onayın bekleniyor" : "Face ID ile doğrulanır"}</small></dd></div>}<div><dt><Clock3 size={18} aria-hidden /> Gün ve saat</dt><dd>{appointment(order.starts_at)}{status === "CONFIRMED" && <small>Varış {slotTime(order.starts_at)}–{slotTime(new Date(Date.parse(order.starts_at) + 30 * 60_000).toISOString())}</small>}<small>{Math.round((Date.parse(order.ends_at) - Date.parse(order.starts_at))/60000)} dakika · Türkiye saati</small></dd></div><div><dt><MapPin size={18} aria-hidden /> Hizmet adresi</dt><dd>{order.address}<small>{order.district_name}, İstanbul</small></dd></div></dl><h3>Satın alınan hizmet kapsamı</h3><p className="commerce-help">{order.scope}</p>{extras.length > 0 && <><h3>Ekstralar</h3><ul className="order-extras">{extras.map(item => <li key={item.id}><span>{item.name}{item.quantity > 1 ? ` × ${item.quantity}` : ""}</span><strong>{money(item.total_minor)}</strong></li>)}</ul></>}{order.customer_note && <><h3>{isProvider ? "Müşterinin notu" : "Ustaya notun"}</h3><p className="commerce-help">{order.customer_note}</p></>}{order.exclusions && <><h3>Dahil olmayanlar</h3><p className="commerce-help">{order.exclusions}</p></>}</section>
      {crew && "decision" in crew && !readOnly && <CrewDecision orderId={order.id} crew={crew} providerName={order.provider_name} canDecide={!isProvider && !isCrew && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status) && !order.arrival_verified_at} />}
      <OrderAssurance order={order} isProvider={isProvider} readOnly={readOnly} />
      <OrderWorkPhotos order={order} isProvider={isProvider || isCrew} readOnly={readOnly} />
      {!readOnly && ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS", "COMPLETED", "DISPUTED"].includes(status) && <OrderContact orderId={order.id} status={status} isProvider={isProvider} otherName={isProvider ? "Müşterin" : order.provider_name} />}
      {isOwner && !readOnly && status === "COMPLETED" && <CustomerRatingPanel orderId={order.id} />}
      {isOwner && !readOnly && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status) && !order.arrival_verified_at && <CrewAssign orderId={order.id} />}
      {isCustomer && ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(status) && <WebPushToggle />}
      {isProvider && next && !order.service_completed_at && <section className="commerce-panel"><h2>Siparişi güncelle</h2>{next === "IN_PROGRESS" && <>
        {faceBlock}
        <label className="commerce-field">2. Müşterinin altı haneli kapı kodu<input ref={codeInput} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} /></label>
        <p className="commerce-help">Kodu kapıdaki müşterinden iste.</p></>}
        {next === "PROVIDER_ON_THE_WAY" && <>{faceBlock}<p className="commerce-help">2. Yola çıkınca müşterin seni canlı izler.</p></>}<button type="button" className="commerce-button" disabled={busy || (next === "IN_PROGRESS" && (code.length !== 6 || !faceOk)) || (next === "PROVIDER_ON_THE_WAY" && !faceOk)} onClick={() => providerStep(next)}>{next === "PROVIDER_ON_THE_WAY" ? "Yola Çıktım" : next === "IN_PROGRESS" ? "Hizmete Başladım" : atDoor ? "İşi Tamamladım" : "Hizmeti Tamamla"}</button></section>}
      {isCustomer && status === "COMPLETED" && <section className="commerce-panel" id="order-review"><h2>Deneyimini paylaş</h2>{reviewed ? <p role="status">Değerlendirmen kaydedildi.</p> : !reviewEligible ? <p className="commerce-help">Bu hizmet için değerlendirme hakkı bulunmuyor veya uygunluk şu anda doğrulanamıyor.</p> : <form onSubmit={async e => { e.preventDefault(); if (await action({ action: "review", rating: Number(rating), comment })) setReviewed(true); }}><label className="commerce-field">Puan<select required value={rating} onChange={e => setRating(e.target.value)}><option value="">Puan seç</option>{[5,4,3,2,1].map(n => <option value={n} key={n}>{n} / 5</option>)}</select></label><label className="commerce-field">Yorum<textarea minLength={10} maxLength={1000} required rows={3} value={comment} onChange={e => setComment(e.target.value)} /></label><button className="commerce-button" disabled={busy}>Değerlendirmeyi Gönder</button></form>}</section>}
      {(isCustomer || (isProvider && !readOnly)) && status !== "PENDING_PAYMENT" && ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(status) && <OrderMore title={isCustomer ? "Hazırlık ve ipuçları" : "Hazırlık ve iş özeti"} hint="İstersen aç">
        {isCustomer && upcomingJob && <PrepChecklist orderId={order.id} kind={jobKind} />}
        {isCustomer && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status) && <CustomerGuide orderId={order.id} />}
        {isCustomer && <SafeVisitShare orderCode={order.id.slice(0, 8).toUpperCase()} service={order.service_name} providerName={order.provider_name} when={appointment(order.starts_at)} />}
        {isProvider && !readOnly && (upcomingJob || status === "IN_PROGRESS") && providerBrief && <ProviderBriefPanel brief={providerBrief} />}
        {isProvider && !readOnly && (upcomingJob || status === "IN_PROGRESS") && <ProviderJobKit kind={jobKind} />}
        {isProvider && !readOnly && <JobBrief orderId={order.id} />}
        {trust && <OrderTrust trust={trust} isProvider={isProvider} />}
      </OrderMore>}
      {trust && !(["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(status) && (isCustomer || (isProvider && !readOnly))) && <OrderTrust trust={trust} isProvider={isProvider} />}
      <OrderMore title="Sipariş geçmişi"><ol className="commerce-history">{events.map(event => <li key={event.id}><span>{orderLabels[event.status]}</span><time dateTime={event.created_at}>{appointment(event.created_at)}</time></li>)}</ol></OrderMore>
    </div><aside className="commerce-summary"><p className="commerce-eyebrow">SİPARİŞ ÖZETİ</p><h2>{order.service_name}</h2>{order.variant_name && <p>{order.variant_name}</p>}<dl>{isOwner && <div><dt>Hizmet bedeli</dt><dd>{money(order.service_price_minor ?? order.total_minor)}</dd></div>}{extras.length > 0 && order.base_price_minor != null && <div><dt>Paket</dt><dd>{money(order.base_price_minor)}</dd></div>}{extras.length > 0 && <div><dt>Ekstralar</dt><dd>+{money(order.addons_minor ?? extras.reduce((sum, item) => sum + item.total_minor, 0))}</dd></div>}{!isProvider && customerFee > 0 && extras.length === 0 && <div><dt>Hizmet bedeli</dt><dd>{money(order.service_price_minor ?? order.total_minor - customerFee)}</dd></div>}{!isProvider && customerFee > 0 && <div><dt>FUWU hizmet bedeli</dt><dd>+{money(customerFee)}</dd></div>}<div><dt>Ödeme yöntemi</dt><dd>{atDoor ? "Kapıda, iş bitince" : "Kartla"}</dd></div><div><dt>Ödeme durumu</dt><dd>{atDoor ? paymentText(order) : order.payment_status === "PAID" ? "Onaylandı (deneme)" : order.payment_status === "REFUND_PENDING" ? "İade bekliyor" : order.payment_status === "REFUNDED" ? "İade edildi" : order.payment_status === "FAILED" ? "Başarısız" : "Ödenmedi"}</dd></div></dl>{!isProvider && <div className="commerce-summary-total"><span>Toplam · tüm ücretler dahil</span><strong>{money(order.total_minor)}</strong></div>}{isCustomer && doorDue && <p className="order-door-pay"><span>İş bitince ustana ödeyeceğin tutar</span><strong>{money(order.total_minor)}</strong><small>İş bitmeden ve bu tutarın üstünde ödeme yapma.</small></p>}{isProvider && atDoor && <p className="order-door-pay"><span>{order.payment_status === "PAID" ? "Müşteriden kapıda tahsil edildi" : "Hizmet bitince müşteriden tahsil edeceğin tutar"}</span><strong>{money(order.total_minor)}</strong><small>Sabit tutar; fazlası istenemez.{isOwner && <> FUWU payı (komisyon ve hizmet bedeli): {money(platformShare)} · Sana kalan: {money(order.total_minor - platformShare)}.</>}</small></p>}{isOwner && !atDoor && <dl><div><dt>FUWU komisyonu{order.provider_commission_bps != null ? ` (%${order.provider_commission_bps / 100})` : ""}</dt><dd>{money(order.commission_minor)}</dd></div><div><dt>Brüt hak ediş</dt><dd>{money(order.provider_gross_minor)}</dd></div><div><dt>İşlem masrafı</dt><dd>{order.processor_fee_minor == null ? "Henüz bildirilmedi" : money(order.processor_fee_minor)}</dd></div></dl>}
      {isCustomer && status === "PENDING_PAYMENT" && <>{!paymentReady && <p className="commerce-notice">Test ödeme altyapısı henüz yapılandırılmadı. Şu anda ödeme alınamıyor.</p>}<button className="commerce-button commerce-desktop-submit" disabled={!paymentReady || busy || expired} onClick={pay}><CreditCard size={18} aria-hidden />{busy ? "Hazırlanıyor…" : "Ödemeye Geç"}</button></>}
      {isOwner && !atDoor && <p className="commerce-help">Kuruluş kesintisi: {order.provider_processor_fee_minor == null ? "henüz doğrulanmadı" : money(order.provider_processor_fee_minor)}.</p>}{isOwner && !atDoor && <p className="commerce-notice">Hak ediş: {finance?.payout_state ? payoutLabels[finance.payout_state] : "ödeme kaydı henüz yok"}.</p>}
      {isCustomer && status === "PENDING_PAYMENT" && <><BookingProgress current={5} withPayment /><p className="commerce-help">Hizmete başlanana kadar sipariş detayından ücretsiz iptal edebilirsin. Ödenen siparişin iadesi kuruluş tarafından doğrulanana kadar beklemede görünür.</p></>}
      {status === "REFUND_PENDING" && <p className="commerce-notice">İade talebi kaydedildi. İade sonucu doğrulanana kadar tamamlandı olarak gösterilmez.</p>}
      {isCustomer && expired && <Link className="commerce-secondary" href={rebookHref || "/services"}>Yeni Gün ve Saat Seç</Link>}
      {isCustomer && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status) && <p className="commerce-help">İş başlayana kadar ücretsiz iptal.</p>}{isCustomer && ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status) && <button className="commerce-secondary" disabled={busy} onClick={() => { if (window.confirm("Siparişi iptal etmek (sözleşmeden caymak) istediğine emin misin? Ücret alınmaz.")) void action({ status: "CANCELLED" }); }}>Siparişi İptal Et</button>}{isCustomer && status === "CANCELLED" && order.cancelled_by !== "provider" && cancelledAt && <p className="commerce-notice" role="status">İptal (cayma) bildirimin {appointment(cancelledAt)} tarihinde alındı ve ustaya iletildi.</p>}{order.legal_version && !readOnly && <Link className="commerce-text-link" href={`/orders/${order.id}/belgeler`}>Ön bilgilendirme formu ve sözleşme</Link>}
      {isCustomer && rescueHref && (order.cancelled_by === "provider" || (status === "DISPUTED" && !order.arrival_verified_at && !order.service_completed_at)) && <section className="commerce-panel" role="status" aria-labelledby="rescue-title"><h2 id="rescue-title"><Navigation size={20} aria-hidden /> {order.cancelled_by === "provider" ? "Ustan gelemeyecek; biz hallederiz." : "Usta gelmediyse biz hallederiz."}</h2><p className="commerce-help">{order.cancelled_by === "provider" ? "Usta randevuyu iptal etti; senden ücret alınmadı." : "Destek kaydın açıldı; ekibimiz ustayla görüşüyor."} Aynı hizmet için ilçende takvimi açık başka ustaları hemen görebilirsin. Uygun usta yoksa ekip sana döner.</p><div className="job-quick-actions"><Link className="commerce-button" href={rescueHref}>Başka Usta Bul</Link><Link className="commerce-secondary" href={`/iletisim?konu=${encodeURIComponent(`Sipariş ${order.id.slice(0, 8).toUpperCase()}: usta ${order.cancelled_by === "provider" ? "iptal etti" : "gelmedi"}`)}`}>Destek İste</Link></div></section>}
      {isOwner && !readOnly && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(status) && <details className="commerce-fallback"><summary>Gelemeyecek misin?</summary><p className="commerce-help">Müşteriye hemen haber verilir. Sık iptal yayın incelemesine girer.</p><button type="button" className="commerce-secondary" disabled={busy} onClick={() => { if (window.confirm("Randevuyu iptal etmek istediğine emin misin? Müşteriye haber verilecek.")) void action({ status: "CANCELLED" }); }}>Randevuyu İptal Et</button></details>}
      {isCustomer && ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS", "COMPLETED"].includes(status) && <button className="commerce-secondary" disabled={busy} onClick={() => action({ status: "DISPUTED" })}>Sipariş İçin Destek İste</button>}
      {message && <p role="alert" className="commerce-error">{message}</p>}
      {isCustomer && rebookHref && order.cancelled_by !== "provider" && <><Link className="commerce-button" href={rebookHref}>Aynı Hizmeti Yeniden Satın Al</Link><p className="commerce-help">Güncel fiyat ve müsaitlik yeniden kontrol edilir. Yeni gün ve saat seçmelisin.</p></>}{["CANCELLED", "PAYMENT_FAILED"].includes(status) && order.cancelled_by !== "provider" && <Link className="commerce-button" href="/services">Yeni Randevu Seç</Link>}
    </aside></div>{isCustomer && status === "PENDING_PAYMENT" && <div className="commerce-sticky"><div><small>Toplam</small><strong>{money(order.total_minor)}</strong></div><button className="commerce-button" disabled={!paymentReady || busy || expired} onClick={pay}>{busy ? "Hazırlanıyor…" : "Ödemeye Geç"}</button></div>}
  </div></LocationGate>;
}
