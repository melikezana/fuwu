import { money } from "@/lib/commerce/display";
import Link from "next/link";
import type { FounderMetrics as Metrics, ProviderCancellationRow } from "@/services/admin/founder-metrics";

// Kurucu paneli: yalnızca gerçek veriden hesaplanan rakamlar. Sıfır "henüz veri yok" olarak, ölçülmeyen kalem "ölçülmüyor" olarak yazılır.
const none = "henüz veri yok";
const num = (value: number) => (value > 0 ? value.toLocaleString("tr-TR") : none);
const rate = (part: number, whole: number) => (whole > 0 ? `%${Math.round((part / whole) * 100)}` : none);
const cash = (minor: number) => (minor > 0 ? money(minor) : none);
const minutes = (value: number | null) => (value === null ? none : `${value.toLocaleString("tr-TR")} dk`);
const eventLabels: Record<string, string> = {
  signup_started: "Kayıt başladı", signup_completed: "Kayıt tamamlandı", category_viewed: "Kategori görüntülendi", ai_diagnosis_started: "Fuwi'ye soruldu",
  ai_diagnosis_completed: "Fuwi değerlendirdi", provider_viewed: "Usta profili açıldı", booking_started: "Rezervasyon başladı", booking_confirmed: "Rezervasyon kesinleşti",
  booking_cancelled: "İptal", service_completed: "Hizmet tamamlandı", price_change_requested: "Ek iş önerildi", price_change_approved: "Ek iş onaylandı",
  support_requested: "Destek istendi", provider_onboarding_completed: "Usta başvurdu",
};

export function FounderMetrics({ metrics, cancellations = [] }: { metrics: Metrics | null; cancellations?: ProviderCancellationRow[] }) {
  if (!metrics) return <details className="commerce-panel control-launch-details"><summary>Kurucu paneli</summary><p className="commerce-notice" role="status">Kurucu ölçümleri okunamadı. Son migration&apos;ların uygulandığını kontrol et.</p></details>;
  const { users, funnel, money: m, timing, demand } = metrics;
  const contribution = m.contribution_per_order_minor;
  return <details className="commerce-panel control-launch-details" open>
    <summary>Kurucu paneli · son {metrics.days} gün</summary>
    <p className="commerce-help">Tüm rakamlar gerçek kayıtlardan hesaplanır; sıfır olan kalem &quot;{none}&quot; yazar. Reklam harcaması, müşteri edinme maliyeti ve yapay zekâ maliyeti henüz ölçülmüyor.</p>
    <h3>Kullanıcılar</h3>
    <dl className="prelaunch-readiness">
      <div><dt>Kayıtlı müşteri</dt><dd>{num(users.customers_registered)}</dd></div>
      <div><dt>Kayıtlı usta</dt><dd>{num(users.providers_registered)}</dd></div>
      <div><dt>Doğrulanmış (yayındaki) usta</dt><dd>{num(users.providers_verified)}</dd></div>
      <div><dt>Aktif müşteri</dt><dd>{num(users.customers_active)}</dd></div>
      <div><dt>Aktif usta</dt><dd>{num(users.providers_active)}</dd></div>
    </dl>
    <h3>Huni</h3>
    <dl className="prelaunch-readiness">
      <div><dt>Rezervasyon başlatıldı</dt><dd>{num(funnel.bookings_started)}</dd></div>
      <div><dt>Rezervasyon kesinleşti</dt><dd>{num(funnel.bookings_confirmed)}</dd></div>
      <div><dt>Tamamlanan hizmet</dt><dd>{num(funnel.services_completed)}</dd></div>
      <div><dt>İptal oranı</dt><dd>{rate(funnel.cancelled, funnel.bookings_confirmed + funnel.cancelled)}</dd></div>
      <div><dt>Uyuşmazlık oranı</dt><dd>{rate(funnel.disputed, funnel.bookings_confirmed)}</dd></div>
      <div><dt>Tekrar kullanım</dt><dd>{rate(funnel.repeat_customers, funnel.completed_customers)}</dd></div>
      <div><dt>Ort. kesinleşme süresi</dt><dd>{minutes(timing.avg_minutes_to_confirm)}</dd></div>
      <div><dt>Yola çıkış → başlama</dt><dd>{minutes(timing.avg_minutes_departure_to_start)}</dd></div>
    </dl>
    <h3>Para</h3>
    <dl className="prelaunch-readiness">
      <div><dt>İşlem hacmi (tamamlanan)</dt><dd>{cash(m.gmv_minor)}</dd></div>
      <div><dt>Gerçekleşen komisyon</dt><dd>{cash(m.commission_minor)}</dd></div>
      <div><dt>Ödeme sağlayıcısı maliyeti</dt><dd>{cash(m.processor_fee_minor)}</dd></div>
      <div><dt>Kapıda ödeme payı</dt><dd>{rate(m.pay_at_door_share, funnel.services_completed)}</dd></div>
      <div><dt>İşlem başına katkı</dt><dd>{contribution === null ? none : money(contribution)}</dd></div>
      <div><dt>Yapay zekâ maliyeti</dt><dd>ölçülmüyor</dd></div>
      <div><dt>Müşteri edinme maliyeti</dt><dd>ölçülmüyor</dd></div>
    </dl>
    <h3>Talep</h3>
    <div className="admin-order-columns">
      <ul className="commerce-help"><li><strong>İlçeye göre sipariş</strong></li>{demand.by_district.length ? demand.by_district.map(row => <li key={row.district}>{row.district}: {row.total}</li>) : <li>{none}</li>}</ul>
      <ul className="commerce-help"><li><strong>Hizmete göre sipariş</strong></li>{demand.by_service.length ? demand.by_service.map(row => <li key={row.service}>{row.service}: {row.total}</li>) : <li>{none}</li>}</ul>
      <ul className="commerce-help"><li><strong>Fuwi&apos;de sorulan kategori</strong></li>{demand.ai_demand.length ? demand.ai_demand.map(row => <li key={row.category}>{row.category}: {row.total}</li>) : <li>{none}</li>}</ul>
    </div>
    <h3>Usta iptalleri (son 90 gün)</h3>
    <p className="commerce-help">Sık iptal eden usta yayın incelemesine alınır (FUWU Rescue).</p>
    {cancellations.length ? <table className="w-full text-left text-sm"><caption className="sr-only">Usta başına iptal ve tamamlanan iş</caption><thead><tr><th scope="col" className="py-2 pr-3">Usta</th><th scope="col" className="py-2 pr-3">İptal</th><th scope="col" className="py-2 pr-3">Tamamlanan</th></tr></thead><tbody>{cancellations.map(row => <tr key={row.provider_id}><th scope="row" className="py-2 pr-3 font-semibold"><Link className="commerce-text-link" href={`/admin/providers?id=${row.provider_id}`}>{row.provider_name}</Link></th><td className="py-2 pr-3 tabular-nums">{row.cancelled}</td><td className="py-2 pr-3 tabular-nums">{row.completed}</td></tr>)}</tbody></table> : <p className="commerce-help">{none}</p>}
    <h3>Olaylar</h3>
    <ul className="commerce-help">{Object.keys(funnel.events).length ? Object.entries(funnel.events).sort((a, b) => b[1] - a[1]).map(([event, total]) => <li key={event}>{eventLabels[event] ?? event}: {total}</li>) : <li>{none}</li>}</ul>
  </details>;
}
