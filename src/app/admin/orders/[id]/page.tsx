import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarClock, MessageCircle, PhoneCall, ShieldCheck, Star, UserRound, Wrench } from "lucide-react";
import { AdminAccessGate } from "@/components/admin/AdminAccessGate";
import { AdminPageShell } from "@/components/admin/AdminUI";
import { ProviderLiveMap } from "@/components/commerce/ProviderLiveMap";
import { appointment, money, orderLabels } from "@/lib/commerce/display";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { isUuid } from "@/lib/utils/validation";
import { getAdminAccess } from "@/services/admin";
import { getServerAuthContext } from "@/services/auth/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sipariş dosyası | Admin", robots: { index: false, follow: false } };

type Event = { action: string; actor: "customer" | "provider" | "admin" | "system"; created_at: string; metadata: Record<string, unknown> | null };
type OrderFile = {
  order: { id: string; status: string; payment_status: string; payment_method: string; service_name: string; provider_id: string; provider_name: string; customer_id: string; district_name: string; starts_at: string; ends_at: string; total_minor: number; commission_minor: number; created_at: string; updated_at: string; service_completed_at: string | null; customer_confirmed_at: string | null; arrival_verified_at: string | null };
  timeline: Event[]; message_count: number; call_count: number; customer_rating: { rating: number; tags: string[] } | null;
  messages: { side: "customer" | "provider"; body: string; created_at: string }[] | null; messages_readable: boolean;
};

const actors = { customer: "Müşteri", provider: "Usta", admin: "Admin", system: "Sistem" } as const;
const when = (value: string | null) => (value ? new Date(value).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const label = (status: unknown) => (typeof status === "string" ? orderLabels[status as keyof typeof orderLabels] ?? status : "");

/** Denetim kaydındaki teknik eylem adlarını operasyon ekibinin okuyacağı cümlelere çevirir. */
function describe(event: Event) {
  const m = event.metadata ?? {};
  switch (event.action) {
    case "commerce.commerce_orders.insert": return "Sipariş oluşturuldu";
    case "commerce.commerce_orders.update": return m.previous_status && m.previous_status !== m.status ? `Durum: ${label(m.previous_status)} → ${label(m.status)}` : `Ödeme durumu: ${String(m.payment_status ?? "")}`;
    case "commerce.payment_transactions.insert": return `Ödeme kaydı açıldı (${String(m.status ?? "")})`;
    case "commerce.payment_transactions.update": return `Ödeme kaydı güncellendi: ${String(m.status ?? "")}${m.refund_state ? ` · iade ${String(m.refund_state)}` : ""}${m.payout_state ? ` · hak ediş ${String(m.payout_state)}` : ""}`;
    case "trust.code.issued": return "Kapı kodu oluşturuldu (iki taraf yan yana)";
    case "trust.code.failed": return "Hatalı kapı kodu denemesi";
    case "trust.presence.verified": return m.step === "arrival" ? `Konum doğrulandı: varış${typeof m.distance_m === "number" ? ` (${m.distance_m} m)` : ""}` : m.step === "customer_confirmation" ? "Müşteri onayını iş yerinde verdi" : `Konum doğrulandı${m.step ? `: ${String(m.step)}` : ""}`;
    case "trust.face.depart": return `Usta yola çıkmadan Face ID ile doğrulandı${m.device ? ` (${String(m.device)})` : ""}`;
    case "trust.depart.verified": return "Usta Face ID onayıyla yola çıktı";
    case "trust.face.verified": return `Usta Face ID ile doğrulandı${m.device ? ` (${String(m.device)})` : ""}`;
    case "trust.completion.requested": return "Usta işi tamamladığını bildirdi";
    case "trust.order.transition": return `Durum değişti${m.status ? `: ${label(m.status)}` : ""}`;
    case "trust.customer.rated": return "Usta müşteriyi puanladı";
    case "trust.scope.decision": return "Kapsam değişikliği kararı verildi";
    case "trust.case.opened": return "Destek / uyuşmazlık kaydı açıldı";
    case "admin.order.chat_viewed": return "Admin yazışmayı görüntüledi";
    default: return event.action;
  }
}

export default async function AdminOrderFilePage({ params }: { params: Promise<{ id: string }> }) {
  const access = await getAdminAccess();
  if (!access.ok && access.reason === "missing-session") redirect(buildLoginRedirectUrl("/admin/marketplace"));
  if (!access.ok) return <AdminAccessGate access={access} />;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await getServerAuthContext();
  const { data, error } = await supabase!.rpc("admin_order_file", { p_order_id: id });
  const file = data as unknown as (OrderFile & { error?: string }) | null;
  if (!error && file?.error === "order_not_found") notFound();
  const shell = (title: string, description: string, children: React.ReactNode) => <AdminAccessGate access={access}><AdminPageShell active="marketplace" breadcrumbLabel="Sipariş dosyası" title={title} description={description}>{children}</AdminPageShell></AdminAccessGate>;
  if (error || !file?.order) return shell("Sipariş dosyası", "Sipariş bilgileri okunamadı.", <p className="commerce-error" role="alert">Sipariş dosyası şu an okunamadı. Son migration&apos;ların uygulandığını ve admin yetkini kontrol et.</p>);
  const o = file.order;
  const events = [...file.timeline].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return shell(o.service_name, `#${o.id.slice(0, 8).toUpperCase()} · ${label(o.status)} · ${o.district_name}`, <div className="admin-order-file">
    <Link className="commerce-back" href="/admin/marketplace">← Siparişlere dön</Link>
    <section className="admin-order-facts" aria-label="Sipariş özeti">
      <div><span>Durum</span><strong>{label(o.status)}</strong></div>
      <div><span>Ödeme</span><strong>{o.payment_method === "PAY_AT_DOOR" ? "Kapıda" : "Online"} · {o.payment_status}</strong></div>
      <div><span>Tutar</span><strong>{money(o.total_minor)}</strong></div>
      <div><span>FUWU komisyonu</span><strong>{money(o.commission_minor)}</strong></div>
    </section>
    <div className="admin-order-columns">
      <div className="admin-order-main">
        {(o.status === "PROVIDER_ON_THE_WAY" || o.status === "IN_PROGRESS") && <ProviderLiveMap orderId={o.id} providerName={o.provider_name || "Usta"} viewer="admin" />}
        <section className="commerce-panel" aria-labelledby="order-timeline-title">
          <h2 id="order-timeline-title"><CalendarClock aria-hidden size={20} /> Zaman çizelgesi</h2>
          {events.length ? <ol className="admin-timeline">{events.map((event, index) => <li key={`${event.created_at}-${index}`} className={`is-${event.actor}`}><time dateTime={event.created_at}>{when(event.created_at)}</time><span className="admin-timeline-actor">{actors[event.actor] ?? event.actor}</span><span>{describe(event)}</span></li>)}</ol> : <p className="commerce-help">Bu sipariş için kayıtlı olay yok.</p>}
        </section>
        <section className="commerce-panel" aria-labelledby="order-chat-admin-title">
          <h2 id="order-chat-admin-title"><MessageCircle aria-hidden size={20} /> Yazışma</h2>
          <p className="commerce-help">{file.message_count} mesaj · <PhoneCall aria-hidden size={14} /> {file.call_count} FUWU numarasıyla arama talebi</p>
          {file.messages_readable && file.messages ? (
            <>
              <p className="commerce-notice">Uyuşmazlık incelemesi için açıldı. Bu görüntüleme denetim kaydına yazıldı.</p>
              <ol className="admin-chat">{file.messages.map((m, index) => <li key={index} className={`is-${m.side}`}><span>{m.side === "customer" ? "Müşteri" : "Usta"} · {when(m.created_at)}</span><p>{m.body}</p></li>)}</ol>
            </>
          ) : <p className="commerce-help"><ShieldCheck aria-hidden size={14} /> Yazışma içeriği yalnızca sipariş uyuşmazlığa düştüğünde görüntülenebilir (KVKK: uyuşmazlık çözümü amacı).</p>}
        </section>
      </div>
      <aside className="admin-order-side">
        <section className="commerce-panel"><h2><UserRound aria-hidden size={18} /> Müşteri</h2><Link className="commerce-text-link" href={`/admin/users/${o.customer_id}`}>Müşteri kaydını aç →</Link>{file.customer_rating ? <p className="commerce-help"><Star aria-hidden size={14} /> Usta bu müşteriye {file.customer_rating.rating}/5 verdi{file.customer_rating.tags.length ? ` · ${file.customer_rating.tags.join(", ")}` : ""}</p> : null}</section>
        <section className="commerce-panel"><h2><Wrench aria-hidden size={18} /> Usta</h2><p>{o.provider_name}</p><Link className="commerce-text-link" href={`/admin/providers?id=${o.provider_id}`}>Usta dosyasını aç →</Link></section>
        <section className="commerce-panel"><h2><CalendarClock aria-hidden size={18} /> Randevu</h2><dl className="admin-order-dates"><div><dt>Randevu</dt><dd>{appointment(o.starts_at)}</dd></div><div><dt>Oluşturuldu</dt><dd>{when(o.created_at)}</dd></div><div><dt>Varış doğrulandı</dt><dd>{when(o.arrival_verified_at)}</dd></div><div><dt>Usta bitirdi</dt><dd>{when(o.service_completed_at)}</dd></div><div><dt>Müşteri onayladı</dt><dd>{when(o.customer_confirmed_at)}</dd></div></dl></section>
        <Link className="commerce-secondary" href={`/orders/${o.id}`}>Siparişi müşteri ekranında aç</Link>
      </aside>
    </div>
  </div>);
}
