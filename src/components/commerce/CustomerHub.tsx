import { CustomerSpotlight } from "./CustomerSpotlight";
import { CustomerNavigation } from "./CustomerNavigation";
import { getOrderCardDetails } from "@/services/commerce/order-cards";
import { HomeReminderToggle } from "./HomeReminderToggle";
import { Home } from "lucide-react";
import Link from "next/link";
import { paymentCopy } from "@/lib/commerce/payment-copy";
import { appointment, money } from "@/lib/commerce/display";
import { redirect } from "next/navigation";
import { CreditCard, Heart, MapPin, ShieldCheck, Star, UserRound } from "lucide-react";
import { sortDistricts } from "@/lib/commerce/discovery-order";
import { getProviderById } from "@/services/providers";
import { ProviderCard } from "@/components/providers/ProviderCard";
import { getServerAuthContext } from "@/services/auth/server";
import { SuspensionNotice } from "@/components/trust/SuspensionNotice";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { OrderList } from "./OrderList";
import { saveCustomerDetails } from "@/app/account/actions";
import { historyStatuses, serviceActiveStatuses, trackingStatuses } from "@/lib/commerce/order-state";
import { LinkPending } from "@/components/ui/LinkPending";
import { OrderChatInbox } from "./OrderChatInbox";
import { AccountDeletionRequest } from "./AccountDeletionRequest";
import { PhoneVerifyCard } from "@/components/auth/PhoneVerifyCard";
import { isAuthSmsConfigured } from "@/lib/sms/availability";
import { getReviewEligibility } from "@/services/reviews";

const views = [["overview", "Siparişlerim"], ["home", "Evim"], ["upcoming", "Yaklaşan Randevular"], ["active", "Aktif Hizmetler"], ["history", "Geçmiş Hizmetler"], ["messages", "Mesajlarım"], ["favorites", "Favori Ustalarım"], ["reviews", "Değerlendirmelerim"], ["addresses", "Adreslerim"], ["payments", "Ödeme Yöntemleri"], ["settings", "Hesap Bilgilerim"], ["support", "Destek"]];
type InboxRow = { order_id: string; unread: number };
type PendingReview = { id: string; service_name: string; provider_name: string; updated_at: string };

/** Değerlendirilmeyi bekleyen son tamamlanan hizmetler (en fazla 5). Uygunluk sunucudaki kurala göre (review_eligible_sources). */
async function pendingReviews(db: NonNullable<Awaited<ReturnType<typeof getServerAuthContext>>["supabase"]>, userId: string): Promise<PendingReview[]> {
  const since = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await db.from("commerce_orders").select("id,service_name,provider_name,provider_id,updated_at").eq("customer_id", userId).eq("status", "COMPLETED").eq("payment_status", "PAID").gte("updated_at", since).order("updated_at", { ascending: false }).limit(10);
  if (error || !data?.length) return [];
  const providers = [...new Set(data.map(o => o.provider_id))];
  const eligible = new Set((await Promise.all(providers.map(id => getReviewEligibility(id, db)))).flat().filter(s => s.kind === "order").map(s => s.id));
  return data.filter(o => eligible.has(o.id)).slice(0, 5);
}
export type CustomerHubParams = { view?: string; page?: string; result?: string };
export async function CustomerHub({ params }: { params: CustomerHubParams }) {
  const view = views.some(([id]) => id === params.view) ? params.view! : "overview";
  const { user, supabase, profile } = await getServerAuthContext();
  if (!user || !supabase) redirect(buildLoginRedirectUrl(`/account?view=${view}`));
  const page = Math.min(10000, Math.max(1, Number.parseInt(params.page || "1") || 1));
  const [upcoming, completed, nextAppointment, activeOrder, anyOrder] = await Promise.all([
    supabase.from("commerce_orders").select("id", { count: "exact", head: true }).eq("customer_id", user.id).in("status", serviceActiveStatuses),
    supabase.from("commerce_orders").select("id", { count: "exact", head: true }).eq("customer_id", user.id).eq("status", "COMPLETED"),
    view === "overview" ? supabase.from("commerce_orders").select("*").eq("customer_id", user.id).eq("status", "CONFIRMED").gte("starts_at", new Date().toISOString()).order("starts_at").limit(1).maybeSingle() : null,
    view === "overview" ? supabase.from("commerce_orders").select("*").eq("customer_id", user.id).in("status", serviceActiveStatuses).or(`status.in.(PROVIDER_ON_THE_WAY,IN_PROGRESS),starts_at.lte.${new Date().toISOString()}`).order("ends_at").limit(1).maybeSingle() : null,
    view === "overview" ? supabase.from("commerce_orders").select("id", { count: "exact", head: true }).eq("customer_id", user.id) : null,
  ]);
  // Menü rozetleri ve "seni bekleyenler": okunmamış mesaj, değerlendirme bekleyen hizmet, ustaların verdiği puan.
  const [inbox, toReview, rating] = await Promise.all([
    supabase.rpc("order_chat_inbox").then(r => (Array.isArray(r.data) ? (r.data as unknown as InboxRow[]) : []), () => [] as InboxRow[]),
    ["overview", "reviews"].includes(view) ? pendingReviews(supabase, user.id).catch(() => [] as PendingReview[]) : Promise.resolve([] as PendingReview[]),
    ["overview", "settings"].includes(view) ? supabase.rpc("trust_my_customer_rating").then(r => (r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data as { average: number | null; count: number } : null), () => null) : Promise.resolve(null),
  ]);
  const unread = inbox.reduce((sum, row) => sum + (Number(row.unread) || 0), 0);
  const unavailable = Boolean(upcoming.error || completed.error || nextAppointment?.error || activeOrder?.error);
  // Hiç siparişi olmayan müşteriye sıfırlarla dolu bir pano yerine şimdi yapabileceklerini gösteririz.
  const fresh = view === "overview" && !unavailable && Boolean(anyOrder) && !anyOrder!.error && anyOrder!.count === 0;
  const title = views.find(([id]) => id === view)![1];
  return <div className="commerce-page fusion-customer-hub"><header className="commerce-page-header"><p className="commerce-eyebrow">HESABIM</p><h1>{view === "overview" ? "Siparişlerim" : title}</h1></header><SuspensionNotice suspendedAt={profile?.suspended_at} /><CustomerNavigation view={view} unread={unread} pendingReviews={toReview.length} />
    {params.result && <p role="status" className="commerce-notice">{params.result === "saved" ? "Bilgilerin kaydedildi." : "Bilgiler kaydedilemedi. Alanları ve bağlantını kontrol edip tekrar dene."}</p>}
    {view === "overview" && (unread > 0 || toReview.length > 0) && <section className="account-waiting" aria-labelledby="account-waiting-title"><h2 id="account-waiting-title">Seni bekleyenler</h2><ul>{unread > 0 && <li><Link href="/account?view=messages"><strong>{unread} okunmamış mesaj</strong><span>Ustan sana yazdı. Mesajlarını aç →</span></Link></li>}{toReview.slice(0, 3).map(order => <li key={order.id}><Link href={`/orders/${order.id}#order-review`}><strong>{order.service_name}</strong><span>{order.provider_name} ile işin nasıldı? Değerlendir →</span></Link></li>)}</ul></section>}
    {fresh && <section className="commerce-panel customer-start" aria-labelledby="customer-start-title"><h2 id="customer-start-title">Henüz siparişin yok</h2><p className="commerce-help">Hizmetini seç, fiyatı baştan gör, ustanın boş saatinden randevunu al. {paymentCopy().firstOrder}.</p><Link className="commerce-button" href="/services">Hizmet seç</Link></section>}
    {view === "overview" && !fresh && <>{unavailable && <p role="alert" className="commerce-notice">Sipariş bilgilerine şu anda ulaşılamıyor.</p>}{!unavailable && <CustomerSpotlight upcoming={nextAppointment?.data ?? null} active={activeOrder?.data ?? null} now={new Date().getTime()} />}<div className="fusion-section-heading"><h2>Süren siparişler</h2><Link className="commerce-button" href="/services">Yeni hizmet</Link></div></>}
    {["overview", "upcoming", "active", "history"].includes(view) && !fresh && <CustomerOrders userId={user.id} history={view === "history"} page={page} view={view} />}
    {view === "overview" && !fresh && !unavailable && <p className="commerce-help"><Link href="/account?view=history">Geçmiş siparişler →</Link></p>}
    {view === "messages" && <OrderChatInbox supabase={supabase} audience="customer" />}
    {view === "addresses" && <CustomerAddresses userId={user.id} />}
    {view === "reviews" && toReview.length > 0 && <section className="commerce-panel account-to-review" aria-labelledby="to-review-title"><h2 id="to-review-title"><Star size={22} aria-hidden /> Değerlendirme bekleyen hizmetler</h2><p className="commerce-help">Yorumun diğer müşterilere doğru ustayı seçmekte yardım eder; usta da seni puanlar (karşılıklı puanlama).</p><ul>{toReview.map(order => <li key={order.id}><span><strong>{order.service_name}</strong> · {order.provider_name}</span><Link className="commerce-button" href={`/orders/${order.id}#order-review`}>Değerlendir</Link></li>)}</ul></section>}
    {view === "reviews" && <CustomerReviews userId={user.id} page={page} />}
    {view === "favorites" && <CustomerFavorites userId={user.id} page={page} />}
    {view === "home" && <CustomerHome userId={user.id} />}
    {view === "payments" && <section className="commerce-panel"><h2><CreditCard size={22} aria-hidden /> Ödeme</h2><p className="commerce-help">{paymentCopy().how}</p></section>}
    {view === "support" && <section className="commerce-panel"><h2>Siparişin için buradayız</h2><p className="commerce-help">Bir hizmetle ilgili sorun yaşadıysan sipariş detayından “Sipariş İçin Destek İste” seçeneğini kullan. Sipariş destek incelemesine alınır ve durumunu aynı ekrandan takip edebilirsin.</p><div className="fusion-actions"><Link className="commerce-button" href="/orders">Siparişimi Seç</Link><a className="commerce-secondary" href="mailto:fuwuhizmet@gmail.com">E-posta ile Destek</a></div><p className="commerce-help">İptal (cayma): hizmete başlanana kadar sipariş detayından ücretsiz yapılır. Ödenen sipariş, kuruluş iadesi doğrulanana kadar beklemede kalır.</p></section>}
    {view === "settings" && <section className="commerce-panel"><h2><UserRound aria-hidden size={22} /> Hesap bilgilerin</h2><p className="commerce-help">Giriş hesabı: {user.email || "Telefon ile giriş"}</p><form action={saveCustomerDetails} className="fusion-form"><input type="hidden" name="action" value="profile" /><label className="commerce-field">Ad soyad<input name="fullName" autoComplete="name" minLength={2} maxLength={120} required defaultValue={profile?.full_name || ""} /></label><label className="commerce-field">Telefon<input name="phone" autoComplete="tel" type="tel" maxLength={20} defaultValue={profile?.phone || ""} /></label><button className="commerce-button">Bilgilerimi Kaydet</button></form><form action="/api/auth/logout" method="post"><button className="commerce-secondary mt-4">Güvenli Çıkış Yap</button></form></section>}
    {view === "settings" && !user.phone_confirmed_at && isAuthSmsConfigured() && <PhoneVerifyCard />}
    {view === "settings" && <nav className="commerce-panel account-more" aria-label="Diğer"><Link href="/account/notifications">Bildirim tercihleri →</Link><Link href="/account?view=reviews">Değerlendirmelerim →</Link><Link href="/account?view=favorites">Favori ustalarım →</Link></nav>}
    {view === "settings" && <section className="commerce-panel" aria-labelledby="customer-rating-title"><h2 id="customer-rating-title"><Star aria-hidden size={22} /> Müşteri puanın</h2>{rating && rating.count > 0 ? <p><strong className="account-rating">{rating.average != null ? Number(rating.average).toLocaleString("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "—"} ★</strong> · {rating.count} usta değerlendirmesi</p> : <p className="commerce-help">Henüz puanın yok. İş bittikten sonra ustalar da müşteriyi puanlar (nezaket, adresin doğruluğu, iletişim); ortalaman burada görünür.</p>}</section>}
    {view === "settings" && <section className="commerce-panel" aria-labelledby="privacy-title"><h2 id="privacy-title"><ShieldCheck aria-hidden size={22} /> Gizlilik ve verilerin</h2><p className="commerce-help">Hangi verilerini neden işlediğimizi <Link href="/kvkk">KVKK aydınlatma metninde</Link> anlattık. Konum yalnızca sen izin verdiğinde (yakın usta bulma, adres doldurma ve aktif sipariş) kullanılır, mesajlar yalnızca sipariş için kullanılır; numaran ustaya gösterilmez.</p><AccountDeletionRequest email={user.email ?? null} /></section>}
    <Link className="commerce-text-link" href="/dashboard/requests">Önceki hizmet kayıtlarım →</Link>
  </div>;
}

async function CustomerFavorites({ userId, page }: { userId: string; page: number }) {
  const { supabase } = await getServerAuthContext();
  const { data, error, count } = await supabase!.from("customer_favorite_providers").select("provider_id", { count: "exact" }).eq("customer_id", userId).order("created_at", { ascending: false }).range((page - 1) * 12, page * 12 - 1);
  if (error) return <p role="alert" className="commerce-notice">Favori ustalarına şu anda ulaşılamıyor. Biraz sonra yeniden deneyebilirsin.</p>;
  if (!data?.length) return <section className="commerce-empty"><Heart size={32} aria-hidden /><h2>İyi bir ustayı kaybetme.</h2><p>Usta kartındaki kalbe dokun. Kaydettiğin ustalar burada seni beklesin.</p><Link className="commerce-button" href="/providers">Usta Bul</Link></section>;
  const providers = (await Promise.all(data.map(row => getProviderById(row.provider_id)))).filter((provider): provider is NonNullable<typeof provider> => provider != null);
  return <><div className="favorite-provider-grid">{providers.map(provider => <ProviderCard key={provider.id} provider={provider} />)}</div>{providers.length < data.length && <p className="commerce-help">Bazı kayıtlı profiller şu anda görüntülenemiyor.</p>}<nav className="fusion-pagination" aria-label="Favori usta sayfaları">{page > 1 && <Link href={`?view=favorites&page=${page - 1}`}>← Önceki<LinkPending /></Link>}{(count ?? 0) > page * 12 && <Link href={`?view=favorites&page=${page + 1}`}>Sonraki →<LinkPending /></Link>}</nav></>;
}

async function CustomerOrders({ userId, history, page, view }: { userId: string; history: boolean; page: number; view: string }) {
  const { supabase } = await getServerAuthContext();
  let query = supabase!.from("commerce_orders").select("*", { count: "exact" }).eq("customer_id", userId).order("starts_at", { ascending: !history }).range((page - 1) * 12, page * 12 - 1);
  query = history ? query.in("status", historyStatuses) : query.in("status", view === "upcoming" ? ["CONFIRMED"] : view === "active" ? serviceActiveStatuses : trackingStatuses);
  if (view === "upcoming") query = query.gte("starts_at", new Date().toISOString());
  const { data, error, count } = await query;
  const details = error ? {} : await getOrderCardDetails(supabase!, data ?? []);
  return <><OrderList orders={data ?? []} details={details} unavailable={Boolean(error)} /><nav className="fusion-pagination" aria-label="Hizmet sayfaları">{page > 1 && <Link href={`?view=${view}&page=${page - 1}`}>← Önceki<LinkPending /></Link>}{(count ?? 0) > page * 12 && <Link href={`?view=${view}&page=${page + 1}`}>Sonraki →<LinkPending /></Link>}</nav></>;
}
// FUWU Home: ev bakım merkezi — tamamlanan hizmetler, yeniden alma, isteğe bağlı bakım hatırlatması, favori ustalar. Konut verisi toplanmaz.
const suggestedMonths = (service: string) => /klima|kombi|petek|baca|halı|koltuk|böcek|ilaç/i.test(service) ? 6 : /temizlik/i.test(service) ? 3 : 12;
async function CustomerHome({ userId }: { userId: string }) {
  const { supabase } = await getServerAuthContext();
  const [orders, reminders, favorites] = await Promise.all([
    supabase!.from("commerce_orders").select("*").eq("customer_id", userId).eq("status", "COMPLETED").order("service_completed_at", { ascending: false, nullsFirst: false }).limit(24),
    supabase!.from("home_maintenance_reminders" as never).select("order_id,months,remind_at,sent_at").eq("user_id" as never, userId as never),
    supabase!.from("customer_favorite_providers").select("provider_id").eq("customer_id", userId).limit(6),
  ]);
  if (orders.error) return <p role="alert" className="commerce-notice">Evim şu anda yüklenemedi.</p>;
  const reminderByOrder = new Map(((reminders.data ?? []) as unknown as { order_id: string; months: number; remind_at: string; sent_at: string | null }[]).map(r => [r.order_id, r]));
  // Tek toplu okuma (usta başına teklif + tek katalog); sipariş başına sorgu yok.
  const details = await getOrderCardDetails(supabase!, orders.data ?? []).catch(() => ({} as Awaited<ReturnType<typeof getOrderCardDetails>>));
  const favoriteProviders = (await Promise.all((favorites.data ?? []).map(f => getProviderById(f.provider_id).catch(() => null)))).filter(Boolean);
  return <div className="fusion-two-columns customer-home">
    <section className="commerce-panel"><h2><Home size={22} aria-hidden /> Evinin hizmet geçmişi</h2>
      {!orders.data?.length ? <p className="commerce-help">Tamamlanan hizmetin olunca burada görünür: ne zaman, hangi usta, kaça; tek dokunuşla yeniden alırsın ve istersen bakım hatırlatması kurarsın.</p> : <ul className="commerce-orders">{orders.data.map(order => { const r = reminderByOrder.get(order.id); return <li key={order.id} className="commerce-order-card">
        <h2>{order.service_name}</h2><p>{appointment(order.service_completed_at ?? order.starts_at)} · {order.provider_name} · {money(order.total_minor)}</p>
        {reminders.error ? <p className="commerce-help">Hatırlatma bilgisi şu anda okunamıyor.</p> : r?.sent_at ? <p className="commerce-help">Hatırlatma gönderildi ({appointment(r.remind_at)}).</p> : null}
        <div className="job-quick-actions">{details[order.id]?.rebookHref && <Link className="commerce-secondary" href={details[order.id]!.rebookHref!}>Yeniden al</Link>}<Link className="commerce-secondary" href={`/orders/${order.id}`}>Belgeler ve sipariş</Link></div>
        <HomeReminderToggle orderId={order.id} months={r && !r.sent_at ? r.months : null} suggested={suggestedMonths(order.service_name)} />
      </li>; })}</ul>}
    </section>
    <section className="commerce-panel"><h2><Heart size={22} aria-hidden /> Favori ustaların</h2>
      {favoriteProviders.length ? <div className="favorite-provider-grid">{favoriteProviders.map(p => <ProviderCard key={p!.id} provider={p!} />)}</div> : <p className="commerce-help">Beğendiğin ustayı profilinden favorile; bir sonraki işte önce onu görürsün.</p>}
      <p className="commerce-help">Sipariş belgelerin (ön bilgilendirme, sözleşme, makbuz) her siparişin kendi sayfasında durur.</p>
    </section>
  </div>;
}
async function CustomerAddresses({ userId }: { userId: string }) {
  const { supabase } = await getServerAuthContext();
  const [addresses, districts] = await Promise.all([supabase!.from("customer_addresses").select("*").eq("customer_id", userId).order("created_at", { ascending: false }).limit(100), supabase!.from("districts").select("id,name").eq("is_active", true).order("name")]);
  if (addresses.error || districts.error) return <p role="alert" className="commerce-notice">Adres defteri şu anda kullanılamıyor. Kurulum ve bağlantı kontrol edilmeli. Satın alma sırasında açık adresini girebilirsin.</p>;
  return <div className="fusion-two-columns"><section className="commerce-panel"><h2><MapPin size={22} aria-hidden /> Kayıtlı adreslerin</h2>{!addresses.data?.length && <p className="commerce-help">Henüz kayıtlı adresin yok.</p>}{addresses.data?.map(address => <article className="fusion-saved-address" key={address.id}><h3>{address.label}</h3><p>{address.address}</p><p className="commerce-help">{districts.data?.find(d => d.id === address.district_id)?.name}, İstanbul</p><form action={saveCustomerDetails}><input type="hidden" name="action" value="delete_address" /><input type="hidden" name="id" value={address.id} /><button className="commerce-secondary">Adresi Sil</button></form></article>)}</section><section className="commerce-panel"><h2>Yeni adres ekle</h2><form className="fusion-form" action={saveCustomerDetails}><input type="hidden" name="action" value="address" /><label className="commerce-field">Adres başlığı<input name="label" placeholder="Örneğin: Evim" required maxLength={60} /></label><label className="commerce-field">İlçe<select name="districtId" required><option value="">İlçe seç</option>{sortDistricts(districts.data ?? []).map(d => <option value={d.id} key={d.id}>{d.name}</option>)}</select></label><label className="commerce-field">Açık adres<textarea name="address" required rows={4} minLength={10} maxLength={1000} autoComplete="street-address" /></label><button className="commerce-button">Adresi Kaydet</button></form></section></div>;
}
async function CustomerReviews({ userId, page }: { userId: string; page: number }) {
  const { supabase } = await getServerAuthContext();
  const { data, error, count } = await supabase!.from("reviews").select("id,order_id,service_request_id,provider_id,rating,comment,created_at", { count: "exact" }).eq("user_id", userId).order("created_at", { ascending: false }).range((page - 1) * 12, page * 12 - 1);
  return <section className="commerce-panel"><h2><Star size={22} aria-hidden /> Değerlendirmelerin</h2>{error ? <p role="alert">Değerlendirmeler okunamadı.</p> : !data?.length ? <p className="commerce-help">Henüz değerlendirmen yok. Tamamlanan hizmetini sipariş detayından değerlendirebilirsin.</p> : data.map(review => <article className="fusion-saved-address" key={review.id}><strong>{review.rating} / 5</strong><p>{review.comment}</p><time dateTime={review.created_at}>{new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(new Date(review.created_at))}</time><br /><Link className="commerce-text-link" href={review.order_id ? `/orders/${review.order_id}` : `/providers/${review.provider_id}#reviews`}>{review.order_id ? "İlgili siparişi gör" : "Usta profilini gör"} →</Link></article>)}<nav className="fusion-pagination" aria-label="Değerlendirme sayfaları">{page > 1 && <Link href={`/account?view=reviews&page=${page - 1}`}>← Önceki</Link>}{(count ?? 0) > page * 12 && <Link href={`/account?view=reviews&page=${page + 1}`}>Sonraki →</Link>}</nav><Link className="commerce-text-link" href="/account?view=history">Tamamlanan Hizmetlerimi Gör →</Link></section>;
}
