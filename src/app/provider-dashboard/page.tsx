import { FuwiFirstStep } from "@/components/dashboard/FuwiFirstStep";
import { FuwiSecretary } from "@/components/dashboard/FuwiSecretary";
import { redirect } from "next/navigation";
import { appRoutes, buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { getProviderDashboardAccess } from "@/services/providers/dashboard";
import { getServerAuthContext } from "@/services/auth/server";
import { SuspensionNotice } from "@/components/trust/SuspensionNotice";
import { getPartnerReadiness } from "@/services/providers/partner";
import { PartnerOverview } from "@/components/dashboard/PartnerOverview";
import { ProviderDashboardApplicationPlaceholder, ProviderDashboardShell } from "@/components/dashboard/ProviderDashboardUI";
import { ProviderCommerceSummary } from "@/components/commerce/ProviderCommerceSummary";
import { ProviderQualityCard } from "@/components/commerce/ProviderQualityCard";
import { directPurchaseEnabled } from "@/lib/prelaunch";
import { SellerInfoNotice } from "@/components/dashboard/SellerInfoNotice";
import { LaunchReadyCard } from "@/components/dashboard/LaunchReadyCard";
import { listDevices } from "@/services/trust/passkeys";
export const dynamic = "force-dynamic";
export const metadata = { title: "FUWU Usta | İşin burada." };
export default async function ProviderDashboardPage() {
 const access = await getProviderDashboardAccess();
 if (!access.ok && access.reason === "missing-session") redirect(buildLoginRedirectUrl(appRoutes.providerDashboard));
 const suspendedAt = (await getServerAuthContext()).profile?.suspended_at ?? null;
 const readiness = access.ok ? await getPartnerReadiness(access.profile.id) : null;
 // Face ID kaydı okunamazsa kart yine de bildirim satırıyla görünür; kayıt uyarısı gösterilmez (yanlış alarm vermez).
 const hasFaceId = access.ok ? await listDevices(access.userId).then(devices => devices.length > 0, () => true) : true;
 return <ProviderDashboardShell active="overview" title="İşin burada." description="Hizmetlerini yönet. Zamanını planla." providerName={access.ok ? access.profile.name : undefined} statusLabel={access.ok ? readiness ? readiness.active ? "Mağaza hazırlığı" : "Hesap pasif" : "Durum okunamadı" : "Başvuru takibi"}>
  <SuspensionNotice suspendedAt={suspendedAt} />
  {access.ok ? <>{access.profile.privateInfoAvailable && <SellerInfoNotice legalName={access.profile.legalName} taxIdentityNumber={access.profile.taxIdentityNumber} payoutAddress={access.profile.payoutAddress} phone={access.profile.phone} />}{readiness && <FuwiFirstStep readiness={readiness} />}{directPurchaseEnabled() && <FuwiSecretary providerId={access.profile.id} />}<LaunchReadyCard hasFaceId={hasFaceId} /><PartnerOverview readiness={readiness} />{directPurchaseEnabled() && <ProviderCommerceSummary providerId={access.profile.id} />}<ProviderQualityCard providerId={access.profile.id} /></> : <ProviderDashboardApplicationPlaceholder application={access.application} applicationStatus={access.applicationStatus} message={access.message} reason={access.reason} />}
 </ProviderDashboardShell>;
}
