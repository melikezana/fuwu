import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminPageShell } from "@/components/admin/AdminUI";
import { AdminAccessGate } from "@/components/admin/AdminAccessGate";
import { MarketplaceInsights } from "@/components/admin/MarketplaceInsights";
import { MarketplaceMetrics } from "@/components/admin/MarketplaceMetrics";
import { getAdminAccess } from "@/services/admin";
import { getMarketplaceSummary } from "@/services/admin/marketplace";
import { getServerAuthContext } from "@/services/auth/server";
import { appointment, money, orderLabels } from "@/lib/commerce/display";
import { payoutLabels } from "@/lib/commerce/finance";
import type { CommerceOrder } from "@/lib/commerce/types";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { reconciliationReasons } from "@/lib/commerce/reconciliation-state";
import { marketplaceAction } from "./actions";
import { OperationsHealth } from "@/components/admin/OperationsHealth";
import { TrustAlerts } from "@/components/admin/TrustAlerts";
import { getTrustAlerts } from "@/services/admin/trust-alerts";
import { getOperationsHealth } from "@/services/health/operations";
import { serviceActiveStatuses } from "@/lib/commerce/order-state";
import { LinkPending } from "@/components/ui/LinkPending";
import { ExportCsvButton } from "@/components/admin/ExportCsvButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marketplace Operasyon Merkezi", robots: { index: false, follow: false } };
const views = [["orders", "Siparişler"], ["payments", "Ödemeler"], ["reconciliation", "Ödeme Mutabakatı"], ["overdue", "Geciken İşler"], ["refunds", "İadeler"], ["payouts", "Hak Edişler"], ["disputes", "Uyuşmazlıklar"], ["health", "Sistem Sağlığı"]];
type Transaction = { status: string; payout_state: string; refund_state: string; environment: string; created_at: string; item_transaction_id?: string | null; has_item_transaction?: boolean };
type AdminOrder = CommerceOrder & { payment_transactions: Transaction | Transaction[] | null };

// Arama: tam sipariş numarası, ekranda görünen 8 haneli kısa kod ya da hizmet/usta/ilçe adı. PostgREST filtre karakterleri temizlenir.
function orderSearch(raw: string | undefined) {
  const q = (raw ?? "").trim().slice(0, 80);
  if (!q) return null;
  const code = q.replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(code)) return { kind: "id" as const, value: code };
  if (/^[0-9a-f]{6,8}$/.test(code)) return { kind: "prefix" as const, low: `${code.padEnd(8, "0")}-0000-0000-0000-000000000000`, high: `${code.padEnd(8, "f")}-ffff-ffff-ffff-ffffffffffff` };
  const text = q.replace(/[,()%*\\"':;]/g, " ").replace(/\s+/g, " ").trim();
  return text.length >= 2 ? { kind: "text" as const, value: text } : null;
}
const isDate = (value: string | undefined) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00+03:00`)));

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<{ view?: string; page?: string; status?: string; result?: string; q?: string; from?: string; to?: string }> }) {
  const access = await getAdminAccess();
  if (!access.ok && access.reason === "missing-session") redirect(buildLoginRedirectUrl("/admin/marketplace"));
  if (!access.ok) return <AdminAccessGate access={access} />;
  const { supabase } = await getServerAuthContext();
  const params = await searchParams;
  const health = params.view === "health" ? await getOperationsHealth(supabase!) : null;
  if (params.view === "health") return <AdminPageShell active="health" title="Sistem Sağlığı" description="Bağlantıları, güvenlik kontrollerini ve tarihli test kanıtlarını izle.">
    <OperationsHealth now={new Date().getTime()} health={health} reconciliationCount={null} configured={{ service: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY), payment: Boolean(process.env.IYZICO_API_KEY && process.env.IYZICO_SECRET_KEY), cron: Boolean(process.env.CRON_SECRET) }} />
  </AdminPageShell>;
  const view = views.some(([id]) => id === params.view) ? params.view! : "orders";
  const page = Math.min(10000, Math.max(1, Number.parseInt(params.page || "1") || 1));
  let query = supabase!.from("commerce_orders").select("*,payment_transactions(status,payout_state,refund_state,environment,created_at,item_transaction_id)", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * 25, page * 25 - 1);
  if (view === "refunds") query = query.in("payment_status", ["REFUND_PENDING", "REFUNDED"]);
  else if (view === "disputes") query = query.eq("status", "DISPUTED");
  else if (view === "payouts") query = query.eq("status", "COMPLETED");
  else if (view === "overdue") query = query.in("status", serviceActiveStatuses).lt("ends_at", new Date().toISOString());
  if (view === "orders" && params.status && Object.hasOwn(orderLabels, params.status)) query = query.eq("status", params.status as CommerceOrder["status"]);
  const search = orderSearch(params.q);
  if (search?.kind === "id") query = query.eq("id", search.value);
  else if (search?.kind === "prefix") query = query.gte("id", search.low).lte("id", search.high);
  else if (search?.kind === "text") query = query.or(`service_name.ilike.%${search.value}%,provider_name.ilike.%${search.value}%,district_name.ilike.%${search.value}%`);
  const from = isDate(params.from) ? params.from! : "", to = isDate(params.to) ? params.to! : "";
  if (from) query = query.gte("starts_at", `${from}T00:00:00+03:00`);
  if (to) { const end = new Date(`${to}T12:00:00+03:00`); end.setUTCDate(end.getUTCDate() + 1); query = query.lt("starts_at", `${end.toISOString().slice(0, 10)}T00:00:00+03:00`); }
  const [summary, queried, reconciliation, trustAlerts] = await Promise.all([getMarketplaceSummary(), view === "reconciliation" ? Promise.resolve(null) : query, view === "reconciliation" ? supabase!.rpc("commerce_admin_reconciliation", { p_page: page }) : Promise.resolve(null), view === "orders" ? getTrustAlerts(supabase) : Promise.resolve(null)]);
  const queue = reconciliation?.data as unknown as { orders: AdminOrder[]; count: number } | null;
  const result = view === "reconciliation" ? { data: queue?.orders ?? [], count: queue?.count ?? 0, error: reconciliation?.error } : queried!;
  const rows = (result.data ?? []) as unknown as AdminOrder[];
  const transaction = (o: AdminOrder) => Array.isArray(o.payment_transactions) ? o.payment_transactions[0] : o.payment_transactions;
  const filters = { ...(params.status ? { status: params.status } : {}), ...(params.q ? { q: params.q.slice(0, 80) } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const pageHref = (p: number) => `/admin/marketplace?${new URLSearchParams({ view, page: String(p), ...filters })}`;
  const csvRows = rows.map(order => ({ id: order.id, status: orderLabels[order.status] ?? order.status, service: order.service_name, provider: order.provider_name, district: order.district_name, starts_at: order.starts_at, total: (order.total_minor / 100).toFixed(2), payment: order.payment_status, method: order.payment_method }));
  return <AdminPageShell active="marketplace" title="Marketplace Operasyon Merkezi" description="Gerçek sipariş kayıtları, doğrulanan test ödemeleri ve operasyonel mutabakat.">
    {view === "orders" && <TrustAlerts alerts={trustAlerts} />}<details className="commerce-panel"><summary>Finans ve büyüme özeti</summary><MarketplaceMetrics summary={summary} /><MarketplaceInsights /></details>
    <nav className="fusion-tabs" aria-label="Marketplace ekranları">{views.map(([id, label]) => <Link key={id} href={`?view=${id}`} aria-current={view === id ? "page" : undefined}>{label}<LinkPending /></Link>)}<Link href="/admin/provider-applications">Usta Başvuruları</Link><Link href="/admin/verifications">Doğrulamalar</Link><Link href="/admin/catalog">Hizmet Kataloğu</Link><Link href="/admin/users">Kullanıcılar</Link><Link href="/admin/reviews">Değerlendirme Moderasyonu</Link><Link href="/admin/revenue">Analitik</Link><Link href="/admin/settings">Komisyon Ayarları</Link><Link href="/admin/audit">Güvenlik ve Audit Log</Link></nav>
    {params.result && <p role="status" className="commerce-notice">{params.result === "checked" ? "Kontrol sonuçları kaydedildi. Her kontrolün sonucunu ve zamanını aşağıdan inceleyin." : params.result === "requested" ? "İşlem talebi işlendi. Güncel ödeme, iade ve hak ediş sonucu aşağıdaki doğrulanmış kayıtlarda gösterilir." : params.result === "rate_limit" ? "Çok fazla işlem. Bir dakika sonra tekrar deneyin." : "İşlem doğrulanamadı. Kayıt ve kuruluş sonucu incelenmeli."}</p>}
    {view === "health" ? <OperationsHealth now={new Date().getTime()} health={health} reconciliationCount={summary?.reconciliation_count ?? null} configured={{ service: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY), payment: Boolean(process.env.IYZICO_API_KEY && process.env.IYZICO_SECRET_KEY), cron: Boolean(process.env.CRON_SECRET) }} /> : <>
      {view !== "reconciliation" && <form className="fusion-filter admin-order-filter" method="get" role="search" aria-label="Sipariş ara"><input type="hidden" name="view" value={view} /><label className="commerce-field">Ara<input name="q" type="search" defaultValue={params.q ?? ""} maxLength={80} placeholder="Sipariş kodu, hizmet, usta ya da ilçe" /></label>{view === "orders" && <label className="commerce-field">Sipariş durumu<select name="status" defaultValue={params.status || ""}><option value="">Tüm durumlar</option>{Object.entries(orderLabels).map(([status, label]) => <option key={status} value={status}>{label}</option>)}</select></label>}<label className="commerce-field">Randevu başlangıcı<input name="from" type="date" defaultValue={from} /></label><label className="commerce-field">Randevu bitişi<input name="to" type="date" defaultValue={to} /></label><button className="commerce-secondary">Filtrele</button>{(params.q || from || to || params.status) && <Link className="commerce-text-link" href={`/admin/marketplace?view=${view}`}>Filtreleri temizle</Link>}<ExportCsvButton filename={`fuwu-siparisler-${view}-${new Date().toISOString().slice(0, 10)}.csv`} rows={csvRows} columns={[{ header: "Sipariş", key: "id" }, { header: "Durum", key: "status" }, { header: "Hizmet", key: "service" }, { header: "Usta", key: "provider" }, { header: "İlçe", key: "district" }, { header: "Randevu", key: "starts_at" }, { header: "Tutar (TL)", key: "total" }, { header: "Ödeme", key: "payment" }, { header: "Yöntem", key: "method" }]} /></form>}
      {result.error ? <p role="alert" className="commerce-notice">Sipariş ve ödeme kayıtları okunamadı. Migration ve RLS yetkilerini kontrol edin.</p> : !rows.length ? <section className="commerce-empty"><h2>Bu görünümde kayıt yok</h2><p>İlgili işlem oluştuğunda burada listelenir.</p></section> : <div className="fusion-operation-list">{rows.map(order => {
        const t = transaction(order);
        const reasons = reconciliationReasons(order, t, new Date().getTime());
        return <article className="commerce-panel" key={order.id}><header className="fusion-section-heading"><div><p className="commerce-eyebrow">#{order.id.slice(0, 8)} · {order.payment_method === "PAY_AT_DOOR" ? "KAPIDA ÖDEME" : "SANDBOX"}</p><h2><Link href={`/admin/orders/${order.id}`}>{order.service_name}</Link></h2><p className="commerce-help">{order.provider_name} · {appointment(order.starts_at)}</p></div><strong>{money(order.total_minor)}</strong></header><dl className="fusion-health"><div><dt>Sipariş</dt><dd>{orderLabels[order.status]}</dd></div><div><dt>Ödeme / kuruluş kaydı</dt><dd>{order.payment_status} / {t?.status || "Oturum yok"}</dd></div><div><dt>FUWU komisyonu</dt><dd>{money(order.commission_minor)}</dd></div><div><dt>Usta brüt payı</dt><dd>{money(order.provider_gross_minor)}</dd></div><div><dt>Kuruluş kesintisi</dt><dd>{order.processor_fee_minor == null ? "Bildirilmedi" : money(order.processor_fee_minor)}</dd></div><div><dt>Hak ediş onayı</dt><dd>{t?.payout_state ? payoutLabels[t.payout_state] : "Ödeme yok"}</dd></div><div><dt>İade işlemi</dt><dd>{t?.refund_state === "REFUNDED" ? "Kuruluş sonucu doğrulandı" : t?.refund_state === "IN_FLIGHT" ? "Mutabakat bekliyor" : "Başlatılmadı"}</dd></div></dl>{reasons.length > 0 && <ul className="commerce-warning" role="status">{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}<div className="fusion-actions">{t && <form action={marketplaceAction}><input type="hidden" name="orderId" value={order.id} /><button className="commerce-secondary" name="action" value="reconcile">Ödeme Sonucunu Sorgula</button></form>}{order.payment_status === "PAID" && t?.payout_state !== "IN_FLIGHT" && t?.refund_state === "NONE" && ["CONFIRMED", "DISPUTED"].includes(order.status) && <form action={marketplaceAction}><input type="hidden" name="orderId" value={order.id} /><button className="commerce-secondary" name="action" value="refund">İade Sürecini Başlat</button></form>}{order.status === "COMPLETED" && t?.payout_state === "NONE" && t?.refund_state === "NONE" && <form action={marketplaceAction}><input type="hidden" name="orderId" value={order.id} /><button className="commerce-secondary" name="action" value="release">Hak Ediş Onayını İste</button></form>}</div></article>;
      })}</div>}
      <nav className="fusion-pagination" aria-label="Sipariş sayfaları">{page > 1 && <Link href={pageHref(page - 1)}>← Önceki</Link>}<span>{page}. sayfa · {result.count ?? "—"} kayıt</span>{(result.count ?? 0) > page * 25 && <Link href={pageHref(page + 1)}>Sonraki →</Link>}</nav>
    </>}
  </AdminPageShell>;
}

