import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileCheck, ScanFace } from "lucide-react";
import { PartnerProfileForms } from "@/components/dashboard/PartnerProfileForms";
import Link from "next/link";
import { ProviderBaseLocation } from "@/components/dashboard/ProviderBaseLocation";
import { AccountDeletionRequest } from "@/components/commerce/AccountDeletionRequest";
import { GalleryManager } from "@/components/dashboard/GalleryManager";
import { ProfileImageUploader } from "@/components/dashboard/ProfileImageUploader";
import {
  getProviderDashboardStatusBadgeView,
  ProviderDashboardApplicationPlaceholder,
  ProviderDashboardShell,
  ProviderProfileField,
  ProviderStatusBadge,
} from "@/components/dashboard/ProviderDashboardUI";
import { appRoutes } from "@/lib/constants/navigation";
import {
  getProviderAvailabilityLabel,
  providerAvailabilityOptions,
} from "@/lib/constants/providers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProviderGallery } from "@/services/providers/gallery";
import {
  getProviderDashboardAccess,
  updateProviderDashboardAvailability,
} from "@/services/providers/dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil | Usta Paneli",
  description: "FUWU onaylı usta profil bilgileri görünümü.",
};

type SearchParams = Record<string, string | string[] | undefined>;

type ProviderDashboardProfilePageProps = {
  searchParams?: Promise<SearchParams>;
};

type AvailabilityFeedback = {
  body: string;
  title: string;
  tone: "error" | "success";
};

const availabilityActionMessages: Record<string, AvailabilityFeedback> = {
  "availability-invalid": {
    body: "Seçilen uygunluk değeri FUWU operasyon modeliyle uyumlu değil.",
    title: "Uygunluk güncellenemedi",
    tone: "error",
  },
  "availability-missing-profile": {
    body: "Bu oturum için bağlı usta profili bulunamadı.",
    title: "Profil bulunamadı",
    tone: "error",
  },
  "availability-schema-missing": {
    body: "Çalışma durumun şu anda güncellenemiyor. Destek ekibi kurulumu kontrol etmeli.",
    title: "Güncelleme kullanılamıyor",
    tone: "error",
  },
  "availability-update-failed": {
    body: "Uygunluk durumunu kaydedemedik. Daha sonra tekrar dene.",
    title: "Güncelleme tamamlanamadı",
    tone: "error",
  },
  "availability-updated": {
    body: "Uygunluk durumu public usta kartlarında kullanılmak üzere güncellendi.",
    title: "Uygunluk güncellendi",
    tone: "success",
  },
  "provider-not-authorized": {
    body: "Bu işlem için bağlı ve onaylı usta rolüyle giriş yapılması gerekiyor.",
    title: "Usta yetkisi gerekli",
    tone: "error",
  },
  "supabase-not-configured": {
    body: "Profil hizmetine şu anda ulaşılamıyor. Daha sonra tekrar dene.",
    title: "Bağlantı kurulamadı",
    tone: "error",
  },
};

function getSearchParamValue(searchParams: SearchParams, key: string) {
  const value = searchParams[key];

  return Array.isArray(value) ? value[0] : value;
}

function getAvailabilityFeedback(searchParams: SearchParams) {
  const messageCode = getSearchParamValue(searchParams, "availabilityAction");

  if (!messageCode) {
    return null;
  }

  return availabilityActionMessages[messageCode] ?? null;
}

function redirectToAvailabilityMessage(code: string): never {
  revalidatePath(appRoutes.providerDashboard);
  revalidatePath(appRoutes.providerDashboardProfile);
  revalidatePath(appRoutes.providers);
  revalidatePath("/");
  redirect(`${appRoutes.providerDashboardProfile}?availabilityAction=${encodeURIComponent(code)}`);
}

async function updateAvailabilityAction(formData: FormData) {
  "use server";

  const value = formData.get("availability");
  const result = await updateProviderDashboardAvailability(
    typeof value === "string" ? value : "",
  );

  redirectToAvailabilityMessage(result.code);
}

function AvailabilityActionNotice({
  feedback,
}: {
  feedback: AvailabilityFeedback | null;
}) {
  if (!feedback) {
    return null;
  }

  const Icon = feedback.tone === "success" ? CheckCircle2 : AlertTriangle;
  const toneClasses =
    feedback.tone === "success"
      ? "border-[rgba(23,116,95,0.24)] bg-[var(--trust-green-soft)] text-[var(--trust-green)]"
      : "border-red-200 bg-red-50 text-red-700";

  return (
    <div className={`rounded-lg border p-4 ${toneClasses}`} role={feedback.tone === "success" ? "status" : "alert"}>
      <div className="flex gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div>
          <p className="text-sm font-semibold">{feedback.title}</p>
          <p className="mt-1 text-sm font-semibold leading-6">{feedback.body}</p>
        </div>
      </div>
    </div>
  );
}

export default async function ProviderDashboardProfilePage({
  searchParams,
}: ProviderDashboardProfilePageProps) {
  const providerAccess = await getProviderDashboardAccess();
  const supabase = providerAccess.ok ? await createSupabaseServerClient() : null;
  const galleryImages =
    providerAccess.ok && supabase
      ? await getProviderGallery(providerAccess.profile.id, supabase)
      : [];
  const resolvedSearchParams = (await searchParams) ?? {};
  const availabilityFeedback = getAvailabilityFeedback(resolvedSearchParams);
  const statusBadge = getProviderDashboardStatusBadgeView(
    providerAccess.ok
      ? providerAccess.application?.status
      : providerAccess.applicationStatus,
    providerAccess.ok,
  );

  return (
    <ProviderDashboardShell
      active="profile"
      description="Profilini ve doğrulama bilgilerini yönet."
      providerName={providerAccess.ok ? providerAccess.profile.name : undefined}
      statusLabel={statusBadge.label}
      statusTone={statusBadge.tone}
      title="Profil Bilgileri"
    >
      {providerAccess.ok ? (
        <>
        <nav className="premium-card provider-account-links mb-4 p-2" aria-label="Hesap">
          {[["/provider-dashboard/payment-info", "Ödeme bilgileri (IBAN)"], ["/provider-dashboard/documents", "Belgelerim"], ["/provider-dashboard/reviews", "Değerlendirmeler"], ["/provider-dashboard/earnings", "Kazançlar"], ["/provider-dashboard/notifications", "Bildirimler"]].map(([href, label]) => (
            <Link key={href} href={href} className="flex min-h-12 items-center justify-between rounded-md px-3 text-sm font-semibold text-[var(--brand-navy)] hover:bg-[var(--brand-orange-soft)]">{label}<span aria-hidden>→</span></Link>
          ))}
        </nav>
        <section className="premium-card p-5 sm:p-6">
          <div className="flex flex-col gap-5 border-b border-[var(--border)] pb-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <ProfileImageUploader
                currentImageUrl={providerAccess.profile.profileImageUrl}
                providerName={providerAccess.profile.name}
              />
              <div className="min-w-0 cursor-default select-none">
              <p className="text-sm font-medium uppercase text-[var(--brand-orange-dark)]">
                Usta profili
              </p>
              <h2 className="mt-2 text-3xl font-bold leading-tight text-[var(--brand-navy)]">
                {providerAccess.profile.name}
              </h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[var(--muted)]">
                {providerAccess.profile.category} hizmeti, {providerAccess.profile.district} bölgesi
              </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <ProviderStatusBadge tone={providerAccess.profile.isActive ? "green" : "orange"}>
                {providerAccess.profile.isActive ? "Aktif" : "Pasif"}
              </ProviderStatusBadge>
              <ProviderStatusBadge tone={providerAccess.profile.isApproved ? "green" : "orange"}>
                {providerAccess.profile.isApproved ? "Onaylı" : "Onay bekliyor"}
              </ProviderStatusBadge>
              <ProviderStatusBadge tone={providerAccess.profile.availability === "müsait" ? "green" : "orange"}>
                {getProviderAvailabilityLabel(providerAccess.profile.availability)}
              </ProviderStatusBadge>
            </div>
          </div>

          <PartnerProfileForms name={providerAccess.profile.name} description={providerAccess.profile.description} /><div className="mt-6 border-t border-[var(--border)] pt-6">
            <GalleryManager
              images={galleryImages}
              providerId={providerAccess.profile.id}
            />
          </div>

          <div className="mt-5 grid gap-4 rounded-lg border border-[rgba(255,138,0,0.24)] bg-[var(--brand-orange-soft)] p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="min-w-0 cursor-default select-none">
              <p className="text-xs font-medium uppercase text-[var(--brand-orange-dark)]">
                Uygunluk yönetimi
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[var(--brand-navy)]">
                Uygunluğunu güncelle.
              </h3>
              <p className="mt-2 text-sm font-semibold leading-6 text-[var(--muted)]">
                Çalışma durumunu açılış için hazırla.
              </p>
            </div>
            <form action={updateAvailabilityAction} className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_auto]">
              <label className="sr-only" htmlFor="providerAvailability">
                Uygunluk durumu
              </label>
              <select
                className="premium-control h-12 min-w-0 px-3.5 text-sm font-semibold outline-none"
                defaultValue={providerAccess.profile.availability}
                id="providerAvailability"
                name="availability"
              >
                {providerAvailabilityOptions.map((availability) => (
                  <option key={availability} value={availability}>
                    {getProviderAvailabilityLabel(availability)}
                  </option>
                ))}
              </select>
              <button
                className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-md bg-[var(--brand-navy)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-navy-deep)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-orange)] focus:ring-offset-2"
                type="submit"
              >
                Güncelle
              </button>
            </form>
          </div>

          {availabilityFeedback ? (
            <div className="mt-4">
              <AvailabilityActionNotice feedback={availabilityFeedback} />
            </div>
          ) : null}

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <ProviderProfileField label="Usta adı" value={providerAccess.profile.name} />
            <ProviderProfileField label="Kategori" value={providerAccess.profile.category} />
            <ProviderProfileField label="İlçe" value={providerAccess.profile.district} />
            <ProviderProfileField label="Telefon" value={providerAccess.profile.phone} />
            <ProviderProfileField label="WhatsApp" value={providerAccess.profile.whatsapp} />
            <ProviderProfileField label="Uygunluk" value={getProviderAvailabilityLabel(providerAccess.profile.availability)} />
            <ProviderProfileField label="Ortalama fiyat aralığı" value={providerAccess.profile.averagePriceRange} />
          </div>

          <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-4">
            <p className="cursor-default select-none text-xs font-medium uppercase text-[var(--muted)]">
              Açıklama
            </p>
            <p className="mt-2 cursor-default select-none text-sm font-semibold leading-7 text-[var(--brand-navy)]">
              {providerAccess.profile.description}
            </p>
          </div>
        </section>
        </>
      ) : (
        <ProviderDashboardApplicationPlaceholder
          application={providerAccess.application}
          applicationStatus={providerAccess.applicationStatus}
          message={providerAccess.message}
          reason={providerAccess.reason}
        />
      )}
      <section className="commerce-panel doc-link-card" id="face-id" aria-labelledby="team-link-title">
        <h2 id="team-link-title"><ScanFace size={20} aria-hidden /> Ekip ve Face ID</h2>
        <p>Telefonlarını Face ID için kaydet, çırak ya da kalfanı ekibine ekle. Her kişi kendi telefonuyla doğrulanır; müşteri kimin geleceğini görür.</p>
        <Link className="commerce-button" href={appRoutes.providerDashboardTeam}>Ekip ve Face ID sayfasına git</Link>
      </section>
      <ProviderBaseLocation />
      <section className="commerce-panel doc-link-card" id="documents">
        <FileCheck aria-hidden size={22} />
        <div>
          <h2>Belgelerim</h2>
          <p className="commerce-help">Kimlik, MYK/ustalık, vergi levhası ve diğer belgelerini her biri için ayrı ayrı ya da hepsini birden gönder. Çok sayfalı belgeler tek PDF&apos;te birleşir.</p>
        </div>
        <Link className="commerce-button" href="/provider-dashboard/documents">Belgelerime git</Link>
      </section>
      <section className="commerce-panel" aria-labelledby="provider-privacy-title">
        <h2 id="provider-privacy-title">Gizlilik ve hesabın</h2>
        <p className="commerce-help">Hesabını silersen profilin yayından kalkar. Süren işlerin varsa önce tamamlanmalıdır. Ayrıntılar: <Link href="/hesap-silme">Hesap ve veri silme</Link>.</p>
        <AccountDeletionRequest email={null} />
      </section>
    </ProviderDashboardShell>
  );
}
