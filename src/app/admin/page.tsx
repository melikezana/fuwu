import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ClipboardList,
  FileText,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  AdminPageShell,
  AdminSummaryCard,
  adminQuickNavItems,
} from "@/components/admin/AdminUI";
import { AdminAccessGate } from "@/components/admin/AdminAccessGate";
import {
  getAdminAccess,
  getAdminDashboardSummary,
  type AdminDashboardSummary,
} from "@/services/admin";
import { 
  getAdminOverviewMetrics,
  getRequestAnalytics,
  getProviderAnalytics,
  getAssignmentMonitoring,
  getRequestReassignmentLogs,
  getLatestAuditLogs,
  type AdminOverviewMetrics,
  type AssignmentMonitoringItem,
  type AuditLogsData,
  type ProviderAnalyticsData,
  type RequestReassignmentLogsData,
  type RequestAnalyticsData,
} from "@/services/admin/operations";
import { MetricCard } from "@/components/admin/MetricCard";
import { readAdminWorkQueue } from "@/components/admin/AdminNav";
import { AdminWorkQueuePanel } from "@/components/admin/AdminWorkQueuePanel";
import { ProviderActivationPanel } from "@/components/admin/ProviderActivationPanel";
import { getActivationQueue } from "@/services/admin/activation";
import { BarChart } from "@/components/admin/BarChart";
import { AdminSection } from "@/components/admin/AdminSection";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { EmptyAdminState } from "@/components/admin/EmptyAdminState";
import {
  PROVIDER_APPLICATION_STATUSES,
  SERVICE_REQUEST_STATUS_LABELS,
  SERVICE_REQUEST_STATUSES,
  normalizeServiceRequestStatus,
} from "@/lib/constants/statuses";
import { appRoutes, buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { MarketplaceMetrics } from "@/components/admin/MarketplaceMetrics";
import { getMarketplaceSummary, getCeoDailySnapshot } from "@/services/admin/marketplace";
import { getPrelaunchSnapshot } from "@/services/admin/prelaunch";
import { PrelaunchDashboard } from "@/components/admin/PrelaunchDashboard";
import { FounderMetrics } from "@/components/admin/FounderMetrics";
import { WeeklyLaunchMetrics } from "@/components/admin/WeeklyLaunchMetrics";
import { getAiUsage, getFounderMetrics, getProviderCancellations } from "@/services/admin/founder-metrics";
import { getWeeklyLaunchMetrics } from "@/services/admin/launch-metrics";
import { directPurchaseEnabled } from "@/lib/prelaunch";
import { getNewSupportMessageCount } from "@/services/admin/support";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Paneli",
  description: "FUWU iç operasyonları için yetkili admin paneli.",
};

function DashboardErrorState({ error }: { error: string }) {
  return (
    <section
      className="rounded-lg border border-red-200 bg-red-50 p-5 text-red-700 shadow-[var(--shadow-card)]"
      role="alert"
    >
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div>
          <h2 className="text-base font-bold">İstatistikler yüklenemedi</h2>
          <p className="mt-1 text-sm font-semibold leading-6">
            {error} Supabase bağlantısını ve admin okuma yetkilerini kontrol
            edin.
          </p>
        </div>
      </div>
    </section>
  );
}

function DashboardSummaryCards({ summary }: { summary: AdminDashboardSummary }) {
  const cards = [
    {
      href: `/admin/provider-applications?status=${PROVIDER_APPLICATION_STATUSES.pending}`,
      icon: ClipboardList,
      label: "Bekleyen Başvurular",
      value: summary.pendingApplications,
    },
    {
      href: "/admin/provider-applications?status=approved",
      icon: UserCheck,
      label: "Onaylanan Başvurular",
      value: summary.approvedApplications,
    },
    {
      href: `/admin/provider-applications?status=${PROVIDER_APPLICATION_STATUSES.rejected}`,
      icon: XCircle,
      label: "Reddedilen Başvurular",
      value: summary.rejectedApplications,
    },
    {
      href: "/admin/service-requests",
      icon: FileText,
      label: "Talepler",
      value: summary.totalServiceRequests,
    },
  ];

  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <AdminSummaryCard
          href={card.href}
          icon={card.icon}
          key={card.label}
          label={card.label}
          value={card.value}
        />
      ))}
    </section>
  );
}

function OperationalAlerts({ overview }: { overview: AdminOverviewMetrics }) {
  const alerts = [];
  if (overview.onayBekleyenUsta > 0) alerts.push(`${overview.onayBekleyenUsta} onay bekleyen usta başvurusu var.`);
  if (overview.bekleyenTalep > 0) alerts.push(`${overview.bekleyenTalep} atanmamış/bekleyen talep var.`);
  if (overview.slaBreachedEmergencyRequests > 0) alerts.push(`${overview.slaBreachedEmergencyRequests} acil talepte usta yanıt SLA'sı aşıldı.`);
  if (overview.aiAssistantOpenAiFailures24h > 0) alerts.push(`Son 24 saatte ${overview.aiAssistantOpenAiFailures24h} AI/OpenAI altyapı hatası kaydedildi.`);
  if (overview.aktifUsta < 10) alerts.push("Aktif usta sayısı düşük, platform kapasitesi sınırlı olabilir.");
  
  if (alerts.length === 0) return null;

  return (
    <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800 text-sm font-semibold">
      <h3 className="flex items-center gap-2 mb-2 text-base font-semibold">
        <AlertTriangle className="h-5 w-5" /> Operasyonel Uyarılar
      </h3>
      <ul className="list-disc pl-5 space-y-1">
        {alerts.map((a, i) => <li key={i}>{a}</li>)}
      </ul>
    </div>
  );
}

function OverviewMetrics({ overview }: { overview: AdminOverviewMetrics }) {
  return (
    <AdminSection title="Operasyonel Özet">
      <div className="flex gap-4 min-w-max pb-2">
        <MetricCard label="Toplam Talep" value={overview.toplamTalep} />
        <MetricCard label="Bekleyen Talep" value={overview.bekleyenTalep} />
        <MetricCard label="İncelenen Talep" value={overview.incelenenTalep} />
        <MetricCard label="Ustaya Yönlendirilen" value={overview.ustayaYonlendirildi} />
        <MetricCard label="Tamamlanan" value={overview.tamamlananTalep} />
        <MetricCard label="İptal Edilen" value={overview.iptalEdilenTalep} />
        <MetricCard label="Aktif Usta" value={overview.aktifUsta} />
        <MetricCard label="Onay Bekleyen Usta" value={overview.onayBekleyenUsta} />
        <MetricCard label="SLA Aşan Acil" value={overview.slaBreachedEmergencyRequests} />
        <MetricCard label="AI OpenAI Hatası (24s)" value={overview.aiAssistantOpenAiFailures24h} />
      </div>
    </AdminSection>
  );
}

function RequestAnalyticsSection({ analytics }: { analytics: RequestAnalyticsData }) {
  if (!analytics) return null;
  const statusData = Object.entries(analytics.byStatus).map(([status, count]) => ({
    label:
      SERVICE_REQUEST_STATUS_LABELS[
        status as keyof typeof SERVICE_REQUEST_STATUS_LABELS
      ] || status,
    value: count,
  }));

  return (
    <AdminSection title="Talep Analitiği">
      <div className="grid gap-6 md:grid-cols-3">
        <BarChart title="Duruma Göre" data={statusData} />
        <BarChart title="Kategoriye Göre" data={analytics.byCategory} />
        <BarChart title="İlçeye Göre" data={analytics.byDistrict} />
      </div>
    </AdminSection>
  );
}

function ProviderAnalyticsSection({ analytics }: { analytics: ProviderAnalyticsData }) {
  if (!analytics) return null;
  return (
    <AdminSection title="Usta Analitiği">
      <div className="flex gap-4 mb-6 min-w-max">
        <MetricCard label="Aktif Ustalar" value={analytics.active} />
        <MetricCard label="Onaylı Ustalar" value={analytics.approved} />
        <MetricCard label="Pasif/Askıda" value={analytics.inactive} />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <BarChart title="Kategoriye Göre" data={analytics.byCategory} />
        <BarChart title="İlçeye Göre" data={analytics.byDistrict} />
      </div>
    </AdminSection>
  );
}

function AssignmentMonitoringSection({ assignments }: { assignments: AssignmentMonitoringItem[] }) {
  return (
    <AdminSection title="Aktif Atamalar ve Eşleşmeler" description="Ustaya yönlendirilmiş ancak henüz tamamlanmamış veya yakın zamanda atanmış son 50 talep.">
      {assignments.length === 0 ? (
        <EmptyAdminState message="Takip edilen atanmış talep bulunmuyor." />
      ) : (
        <>
          <p className="mb-2 text-xs text-[var(--muted)] md:hidden">→ Kaydırarak tüm sütunları gör</p>
          <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b-2 border-[var(--border)]">
                  <th className="py-3 px-4 text-xs font-bold text-[var(--muted)] uppercase">Müşteri Tel</th>
                  <th className="py-3 px-4 text-xs font-bold text-[var(--muted)] uppercase">Kategori & İlçe</th>
                  <th className="py-3 px-4 text-xs font-bold text-[var(--muted)] uppercase">Atanan Usta</th>
                  <th className="py-3 px-4 text-xs font-bold text-[var(--muted)] uppercase">Durum</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => {
                  const normalizedStatus = normalizeServiceRequestStatus(a.status);
                  const statusLabel = normalizedStatus
                    ? SERVICE_REQUEST_STATUS_LABELS[normalizedStatus]
                    : a.status;

                  return (
                    <tr key={a.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-soft)]">
                      <td className="py-3 px-4 text-sm font-semibold text-[var(--brand-navy)]">{a.customerPhone}</td>
                      <td className="py-3 px-4 text-sm font-semibold text-[var(--brand-navy)]">
                        {a.category}<br/>
                        <span className="text-[var(--muted)] font-normal text-xs">{a.district}</span>
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-[var(--brand-orange)]">{a.assignedProviderName}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge
                            status={statusLabel || a.status}
                            tone={
                              normalizedStatus === SERVICE_REQUEST_STATUSES.completed
                                ? "success"
                                : "info"
                            }
                          />
                          {a.slaBreached ? (
                            <StatusBadge status="SLA aşıldı" tone="error" />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminSection>
  );
}

function getReassignmentLogTone(log: RequestReassignmentLogsData["data"][number]) {
  if (
    log.reason === "no_eligible_provider" ||
    log.reason === "no_eligible_provider_dry_run" ||
    log.reason === "max_reassignment_limit_reached"
  ) {
    return "error";
  }

  if (log.reason === "sla_breach_reassigned") {
    return "success";
  }

  return log.isDryRun ? "warning" : "info";
}

function ReassignmentLogsSection({
  logsData,
}: {
  logsData: RequestReassignmentLogsData;
}) {
  const summary = logsData.summary;

  return (
    <AdminSection
      title="SLA Aşım Kayıtları"
      description="Acil talepler için otomatik yeniden atama ve manuel müdahale kayıtları."
    >
      <div className="mb-4 border-b border-[var(--border)] pb-4">
        <p className="text-sm font-semibold leading-6 text-[var(--brand-navy)]">
          Son 7 gün:{" "}
          <span className="font-extrabold text-[var(--brand-orange-dark)]">
            {summary.reassignedCount}
          </span>{" "}
          yeniden atama,{" "}
          <span className="font-extrabold text-[var(--brand-orange-dark)]">
            {summary.adminEscalatedCount}
          </span>{" "}
          admin&apos;e escalate.
        </p>
        <p className="mt-1 text-xs font-semibold leading-5 text-[var(--muted)]">
          Uygun aday yok: {summary.noEligibleProviderCount} · Limit doldu:{" "}
          {summary.maxReassignmentLimitReachedCount} · Canlı karar:{" "}
          {summary.totalDecisionCount}
        </p>
        {summary.requestIdsAboveLimit.length > 0 ? (
          <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs font-bold leading-5 text-red-700">
            Dikkat: {summary.requestIdsAboveLimit.length} talep 3&apos;ten fazla canlı
            yeniden atama denemesi almış görünüyor.
          </p>
        ) : null}
        {logsData.summaryError ? (
          <p className="mt-2 text-xs font-semibold leading-5 text-[var(--muted)]">
            {logsData.summaryError}
          </p>
        ) : null}
      </div>
      {logsData.error ? (
        <EmptyAdminState message={logsData.error} />
      ) : logsData.data.length === 0 ? (
        <EmptyAdminState message="Kayıtlı SLA aşım kaydı bulunmuyor." />
      ) : (
        <>
          <p className="mb-2 text-xs text-[var(--muted)] md:hidden">→ Kaydırarak tüm sütunları gör</p>
          <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-[var(--border)]">
                  <th className="px-4 py-3 text-xs font-bold uppercase text-[var(--muted)]">Zaman</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-[var(--muted)]">Talep</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-[var(--muted)]">Önceki Usta</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-[var(--muted)]">Yeni Usta</th>
                  <th className="px-4 py-3 text-xs font-bold uppercase text-[var(--muted)]">Sonuç</th>
                </tr>
              </thead>
              <tbody>
                {logsData.data.map((log) => (
                  <tr
                    className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-soft)]"
                    key={log.id}
                  >
                    <td className="px-4 py-3 text-sm font-semibold text-[var(--brand-navy)]">
                      {new Date(log.createdAt).toLocaleString("tr-TR")}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-[var(--brand-navy)]">
                      {log.requestLabel}
                      <br />
                      <span className="text-xs font-normal text-[var(--muted)]">
                        {log.category} / {log.district}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-[var(--brand-navy)]">
                      {log.previousProviderName}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-[var(--brand-orange)]">
                      {log.newProviderName}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={log.reasonLabel}
                        tone={getReassignmentLogTone(log)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminSection>
  );
}

function AuditLogsSection({ logsData }: { logsData: AuditLogsData }) {
  return (
    <AdminSection title="Sistem İşlem Geçmişi (Audit Logs)">
      {logsData.error ? (
        <EmptyAdminState message="Audit log altyapısı için tablo hazırlandığında burada işlem geçmişi görünecek." />
      ) : logsData.data.length === 0 ? (
        <EmptyAdminState message="Kayıtlı işlem geçmişi bulunmuyor." />
      ) : (
        <>
          <p className="mb-2 text-xs text-[var(--muted)] md:hidden">→ Kaydırarak tüm sütunları gör</p>
          <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th className="py-2 px-4 text-xs font-bold text-[var(--muted)] uppercase">Tarih</th>
                  <th className="py-2 px-4 text-xs font-bold text-[var(--muted)] uppercase">Aksiyon</th>
                  <th className="py-2 px-4 text-xs font-bold text-[var(--muted)] uppercase">Varlık Türü</th>
                </tr>
              </thead>
              <tbody>
                {logsData.data.map((l) => (
                  <tr key={l.id} className="border-b border-[var(--border)] last:border-0">
                    <td className="py-2 px-4 text-sm text-[var(--muted)]">
                      {new Date(l.created_at).toLocaleString("tr-TR")}
                    </td>
                    <td className="py-2 px-4 text-sm font-bold text-[var(--brand-navy)]">{l.action}</td>
                    <td className="py-2 px-4 text-sm text-[var(--brand-orange)]">{l.entity_type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminSection>
  );
}

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ legacy?: string }> }) {
  const adminAccess = await getAdminAccess();

  if (!adminAccess.ok && adminAccess.reason === "missing-session") {
    redirect(buildLoginRedirectUrl(appRoutes.adminDashboard));
  }

  if (!adminAccess.ok) {
    return <AdminAccessGate access={adminAccess} />;
  }

  const dashboard = await getAdminDashboardSummary();
  const { summary } = dashboard;
  const [marketplace, today, prelaunch, newSupportCount, weeklyMetrics, founderMetrics, providerCancellations, aiUsage] = await Promise.all([directPurchaseEnabled() ? getMarketplaceSummary() : Promise.resolve(null), directPurchaseEnabled() ? getCeoDailySnapshot() : Promise.resolve(null), getPrelaunchSnapshot(), getNewSupportMessageCount(), getWeeklyLaunchMetrics(), getFounderMetrics(), getProviderCancellations(), getAiUsage()]);

  const includeLegacy = (await searchParams).legacy === "1";
  const [workQueue, activation] = await Promise.all([readAdminWorkQueue(), getActivationQueue()]);
  const [overview, reqAnalytics, provAnalytics, assignments, reassignmentLogs, auditLogs] = await Promise.all([
    includeLegacy ? getAdminOverviewMetrics() : null,
    includeLegacy ? getRequestAnalytics() : null,
    includeLegacy ? getProviderAnalytics() : null,
    includeLegacy ? getAssignmentMonitoring() : null,
    includeLegacy ? getRequestReassignmentLogs() : null,
    includeLegacy ? getLatestAuditLogs() : null,
  ]);

  return (
    <AdminAccessGate access={adminAccess}>
      <AdminPageShell
      active="dashboard"
      description="Usta ağını, müşteri ilgisini ve sistem hazırlığını yönet."
      isConfigured={dashboard.isConfigured}
      title="İşler kontrol altında."
    >
      <AdminWorkQueuePanel queue={workQueue} />
      <ProviderActivationPanel rows={activation.rows} error={activation.error} />
      {newSupportCount ? <Link className="commerce-warning mb-6 block" href="/admin/support?status=new">{newSupportCount} yeni destek mesajı yanıt bekliyor · Gelen kutusunu aç →</Link> : null}
      <PrelaunchDashboard snapshot={prelaunch} />
      <FounderMetrics metrics={founderMetrics} cancellations={providerCancellations} ai={aiUsage} />
      <WeeklyLaunchMetrics metrics={weeklyMetrics} />
      {marketplace && today && <details className="fusion-legacy"><summary>Deneme ortamı sipariş operasyonu</summary><MarketplaceMetrics summary={marketplace} today={today} /></details>}
      <details className="fusion-legacy"><summary>Önceki talep sistemi · ayrı operasyon ve istatistikler</summary><p className="commerce-help">Bu kayıtlar yeni siparişlerin GMV ve komisyon toplamına dahil değildir. Eski ödeme kayıtlarının ortamı doğrulanmadığından muhasebe geliri olarak kullanmayın.</p>
      {dashboard.error ? (
        <DashboardErrorState error={dashboard.error} />
      ) : (
        <DashboardSummaryCards summary={summary} />
      )}

      </details>
      <section className="mt-6 rounded-lg border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-[var(--brand-navy)]">
              Hızlı Geçiş
            </h2>
            <p className="mt-1 text-sm font-semibold leading-6 text-[var(--muted)]">
              Operasyon ekranlarına doğrudan ulaş.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {adminQuickNavItems.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                className="flex min-h-20 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:border-[rgba(255,138,0,0.42)] hover:bg-[var(--brand-orange-soft)]"
                href={item.href}
                key={item.key}
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white text-[var(--brand-orange-dark)]">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </section>

      <details className="fusion-legacy" id="legacy-operations" open={includeLegacy}><summary>Önceki talepler · analiz ve atama izleme</summary>
      {!includeLegacy && <Link className="commerce-secondary" href="/admin?legacy=1#legacy-operations">Geçmiş Analizleri Yükle</Link>}
      {overview && <OperationalAlerts overview={overview} />}
      {overview && <OverviewMetrics overview={overview} />}
      {reqAnalytics && <RequestAnalyticsSection analytics={reqAnalytics} />}
      {provAnalytics && <ProviderAnalyticsSection analytics={provAnalytics} />}
      {assignments && <AssignmentMonitoringSection assignments={assignments} />}
      {reassignmentLogs && <ReassignmentLogsSection logsData={reassignmentLogs} />}
      </details>
      {auditLogs && <details className="fusion-legacy"><summary>Son işlem kayıtları</summary><AuditLogsSection logsData={auditLogs} /></details>}
      
      </AdminPageShell>
    </AdminAccessGate>
  );
}
