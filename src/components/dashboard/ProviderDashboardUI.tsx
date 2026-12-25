import Link from "next/link";
import type { ReactNode } from "react";
import {
  BadgeCheck,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Eye,
  FileCheck,
  Inbox,
  MessageCircle,
  LayoutDashboard,
  ScanFace,
  ShieldCheck,
  Star,
  UserRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { appRoutes } from "@/lib/constants/navigation";
import { cn } from "@/lib/utils";
import { directPurchaseEnabled } from "@/lib/prelaunch";
import { getUstaState } from "@/app/fuwi/actions";

type ProviderDashboardNavKey =
  | "overview"
  | "profile"
  | "paymentInfo"
  | "requests"
  | "earnings"
  | "reviews"
  | "notifications"
  | "calendar"
  | "store"
  | "orders"
  | "documents"
  | "messages"
  | "team";

type ProviderDashboardAccessReason =
  | "missing-session"
  | "missing-provider-profile"
  | "pending-application"
  | "pending-provider-profile"
  | "rejected-application";

type ProviderDashboardApplicationStatus = "pending" | "approved" | "rejected";
type ProviderDashboardStatusTone = "green" | "orange" | "red" | "muted";

type ProviderDashboardApplicationDetails = {
  category: string;
  createdAt: string;
  district: string;
  experienceYears: number;
  fullName: string;
  phone: string;
  status: ProviderDashboardApplicationStatus;
};

type ProviderDashboardShellProps = {
  active: ProviderDashboardNavKey;
  children: ReactNode;
  description: string;
  providerName?: string;
  statusLabel?: string;
  statusTone?: ProviderDashboardStatusTone;
  title: string;
};

type SummaryCardProps = {
  description: string;
  href: string;
  icon: LucideIcon;
  label: string;
  value: string;
};

type ProfileFieldProps = {
  label: string;
  value: string;
};

const providerNavItems: Array<{
  href: string;
  icon: LucideIcon;
  key: ProviderDashboardNavKey;
  label: string;
}> = [
  { href: "/provider-dashboard/store", icon: ClipboardList, key: "store", label: "Hizmetlerim" },
  { href: "/provider-dashboard/orders", icon: Calendar, key: "orders", label: "Siparişler" },
  { href: appRoutes.providerDashboardMessages, icon: MessageCircle, key: "messages", label: "Mesajlar" },
  { href: appRoutes.providerDashboardDocuments, icon: FileCheck, key: "documents", label: "Belgelerim" },
  { href: appRoutes.providerDashboardTeam, icon: ScanFace, key: "team", label: "Ekip ve Face ID" },
  {
    href: appRoutes.providerDashboard,
    icon: LayoutDashboard,
    key: "overview",
    label: "Ana Sayfa",
  },
  {
    href: appRoutes.providerDashboardProfile,
    icon: UserRound,
    key: "profile",
    label: "Profil",
  },
  {
    href: appRoutes.providerDashboardPaymentInfo,
    icon: CreditCard,
    key: "paymentInfo",
    label: "Ödeme Bilgileri",
  },
  {
    href: appRoutes.providerDashboardRequests,
    icon: ClipboardList,
    key: "requests",
    label: "Önceki İşler",
  },
  {
    href: appRoutes.providerDashboardEarnings,
    icon: WalletCards,
    key: "earnings",
    label: "Kazançlar",
  },
  {
    href: appRoutes.providerDashboardReviews,
    icon: Star,
    key: "reviews",
    label: "Değerlendirmeler",
  },
  {
    href: appRoutes.providerDashboardNotifications,
    icon: Bell,
    key: "notifications",
    label: "Bildirimler",
  },
  {
    href: appRoutes.providerDashboardCalendar,
    icon: Calendar,
    key: "calendar",
    label: "Takvim",
  },
];




export function getProviderDashboardStatusBadge(
  applicationStatus?: ProviderDashboardApplicationStatus,
  isActiveProvider = false,
): { label: string; tone: ProviderDashboardStatusTone } {
  if (isActiveProvider || applicationStatus === "approved") {
    return { label: "Usta hesabın aktif", tone: "green" };
  }

  if (applicationStatus === "pending") {
    return { label: "Başvuru alındı", tone: "green" };
  }

  if (applicationStatus === "rejected") {
    return { label: "Başvuru reddedildi", tone: "red" };
  }

  return { label: "Başvuru bekleniyor", tone: "orange" };
}

export function getProviderDashboardStatusBadgeView(
  applicationStatus?: ProviderDashboardApplicationStatus,
  isActiveProvider = false,
): { label: string; tone: ProviderDashboardStatusTone } {
  const labels = {
    active: "Usta hesab\u0131n\u0131z aktif",
    pending: "Ba\u015fvuru al\u0131nd\u0131",
    rejected: "Ba\u015fvuru reddedildi",
    waiting: "Ba\u015fvuru bekleniyor",
  } as const;

  if (isActiveProvider || applicationStatus === "approved") {
    return { label: labels.active, tone: "green" };
  }

  if (applicationStatus === "pending") {
    return { label: labels.pending, tone: "green" };
  }

  if (applicationStatus === "rejected") {
    return { label: labels.rejected, tone: "red" };
  }

  return { label: labels.waiting, tone: "orange" };
}

export function formatProviderRating(rating: number) {
  return Number.isFinite(rating)
    ? rating.toLocaleString("tr-TR", {
        maximumFractionDigits: 1,
        minimumFractionDigits: 1,
      })
    : "0,0";
}

export function ProviderDashboardShell({
  active,
  children,
  description,
  providerName,
  // Yükleme iskeletinde "Başvuru bekleniyor" gibi yanıltıcı bir durum göstermeyiz; sayfa veriyle gerçek durumu geçirir.
  statusLabel = "Hesap durumu yükleniyor…",
  statusTone = "muted",
  title,
}: ProviderDashboardShellProps) {
  const statusToneClasses: Record<ProviderDashboardStatusTone, string> = {
    green:
      "border-[rgba(23,116,95,0.2)] bg-[var(--trust-green-soft)] text-[var(--trust-green)]",
    orange:
      "border-[rgba(255,138,0,0.28)] bg-[var(--brand-orange-soft)] text-[var(--brand-orange-dark)]",
    red: "border-red-200 bg-red-50 text-red-700",
    muted: "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]",
  };

  const navOrder: ProviderDashboardNavKey[] = directPurchaseEnabled() ? ["overview", "orders", "messages", "calendar", "store", "profile"] : ["overview", "store", "calendar", "profile", "documents"];
  return (
    <div className="premium-page-shell partner-panel-shell min-h-full">
      <section className="premium-page-band">
        <Container className="max-w-7xl py-4 sm:py-10">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 cursor-default select-none">
              <p className="text-xs font-medium uppercase text-[var(--brand-orange-dark)]">
                FUWU USTA
              </p>
              <h1 className="mt-1 text-2xl font-bold leading-tight text-[var(--brand-navy)] sm:text-4xl">
                {title}
              </h1>
              <p className="mt-1.5 max-w-3xl text-xs font-semibold leading-relaxed text-[var(--muted)] sm:text-base">
                {description}
              </p>
            </div>

            <div
              className={cn(
                "inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium leading-4",
                statusToneClasses[statusTone],
              )}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden />
              {providerName ? `${providerName} · ${statusLabel}` : statusLabel}
            </div>
          </div>

          <nav className="provider-panel-navigation mt-4 flex flex-wrap gap-2 pb-1 sm:mt-6" aria-label="Usta paneli menüsü">
            {/* Sade menü: günlük işler. Ödeme bilgisi, belgeler, yorumlar, bildirimler ve kazançlar Profil sayfasından açılır. */}
            {navOrder.map(key => providerNavItems.find(item => item.key === key)).filter((item): item is (typeof providerNavItems)[number] => Boolean(item)).map((item) => {
              const Icon = item.icon;
              const isActive = active === item.key || (item.key === "profile" && !navOrder.includes(active as ProviderDashboardNavKey));

              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 max-w-full items-center gap-2 rounded-md border px-3 py-2 text-xs sm:text-sm font-semibold leading-5 transition-all hover:-translate-y-0.5",
                    isActive
                      ? "border-[rgba(255,138,0,0.48)] bg-[var(--brand-orange-soft)] text-[var(--brand-navy)] shadow-[var(--shadow-action)]"
                      : "border-[var(--border)] bg-white text-[var(--muted)] hover:bg-[var(--brand-orange-soft)] hover:text-[var(--brand-navy)]",
                  )}
                  href={item.href}
                  key={item.key}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </Container>
      </section>

      <Container className="max-w-7xl py-4 sm:py-8">{children}</Container>
    </div>
  );
}

function getProviderDashboardStatusViewClean(
  reason: ProviderDashboardAccessReason,
  applicationStatus?: ProviderDashboardApplicationStatus,
) {
  const labels = {
    active: "Usta hesab\u0131n\u0131z aktif",
    pending: "Ba\u015fvuru al\u0131nd\u0131",
    rejected: "Ba\u015fvuru reddedildi",
    waiting: "Ba\u015fvuru bekleniyor",
  } as const;

  if (applicationStatus === "approved") {
    return {
      body: "Usta hesab\u0131n\u0131z aktif",
      cta: false,
      eyebrow: "Onay tamamland\u0131",
      headline: "Usta hesab\u0131n\u0131z aktif",
      label: labels.active,
    };
  }

  if (applicationStatus === "rejected" || reason === "rejected-application") {
    return {
      body: "Ba\u015fvurunuz reddedildi",
      cta: true,
      eyebrow: labels.rejected,
      headline: "Ba\u015fvurunuz reddedildi",
      label: labels.rejected,
    };
  }

  if (
    applicationStatus === "pending" ||
    reason === "pending-application" ||
    reason === "pending-provider-profile"
  ) {
    return {
      body: "Ba\u015fvurunuz de\u011ferlendirmede",
      cta: false,
      eyebrow: labels.pending,
      headline: "Ba\u015fvurunuz de\u011ferlendirmede",
      label: labels.pending,
    };
  }

  if (reason === "missing-session") {
    return {
      body:
        "Ba\u015fvuru olu\u015fturmak veya mevcut ba\u015fvuru durumunu g\u00f6rmek i\u00e7in FUWU hesab\u0131nla devam et.",
      cta: true,
      eyebrow: "Hesap do\u011frulamas\u0131",
      headline: "Usta a\u011f\u0131na kat\u0131lmak i\u00e7in giri\u015f yap",
      label: labels.waiting,
    };
  }

  return {
    body:
      "Hizmet alan\u0131n\u0131, \u00e7al\u0131\u015fma b\u00f6lgeni ve ileti\u015fim bilgilerini payla\u015farak usta a\u011f\u0131na ba\u015fvur.",
    cta: true,
    eyebrow: labels.waiting,
    headline: "Usta a\u011f\u0131na kat\u0131lmaya haz\u0131r m\u0131s\u0131n?",
    label: labels.waiting,
  };
}

function formatApplicationDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

type OnboardingStep = { label: string; value: string; href?: string; done: boolean };

/**
 * Onaylanmamış usta: okunacak kartlar yerine dokunulan adımlar (Martı TAG / Trendyol Go kurye başvurusu gibi).
 * Başvuru → Belgeler → Face ID; her satır doğrudan ilgili sayfayı açar, beklenen adım kilitli görünür.
 */
export async function ProviderDashboardApplicationPlaceholder({
  application,
  applicationStatus,
  reason = "missing-provider-profile",
}: {
  application?: ProviderDashboardApplicationDetails;
  applicationStatus?: ProviderDashboardApplicationStatus;
  message?: string;
  reason?: ProviderDashboardAccessReason;
}) {
  const statusView = getProviderDashboardStatusViewClean(reason, application?.status ?? applicationStatus);
  const state = await getUstaState().catch(() => null);
  const signed = state?.signedIn ? state : null;
  const status = application?.status ?? applicationStatus ?? signed?.application?.status;
  const rejected = status === "rejected" || reason === "rejected-application";
  const applied = Boolean(application || signed?.application) && !rejected;
  const approved = Boolean(signed?.approved) || status === "approved";
  const missing = signed ? signed.documents.filter(document => document.required && (document.status === "missing" || document.status === "rejected" || document.status === "expired")).length : null;
  const steps: OnboardingStep[] = [
    applied
      ? { label: "Başvuru", value: approved ? "Onaylandı" : "İnceleniyor", done: true }
      : { label: "Başvuru", value: rejected ? "Yeniden başvur" : "Başla", href: rejected ? appRoutes.providerApplication : appRoutes.providerChat, done: false },
    applied
      ? { label: "Belgeler", value: missing === 0 ? "Tamam" : missing ? `${missing} eksik` : "Yükle", href: appRoutes.providerDashboardDocuments, done: missing === 0 }
      : { label: "Belgeler", value: "Başvurudan sonra", done: false },
    signed && signed.faceDevices > 0
      ? { label: "Face ID", value: "Hazır", done: true }
      : approved
        ? { label: "Face ID", value: "Ekle", href: `${appRoutes.providerDashboardProfile}#face-id`, done: false }
        : { label: "Face ID", value: "Onaydan sonra", done: false },
  ];

  return (
    <section className="grid gap-4" aria-labelledby="usta-steps-title">
      <article className="premium-card p-5 sm:p-6">
        <p className="text-xs font-medium uppercase text-[var(--brand-orange-dark)]">{statusView.eyebrow}</p>
        <h2 id="usta-steps-title" className="mt-1 text-2xl font-bold leading-tight text-[var(--brand-navy)]">{statusView.headline}</h2>
        <ol className="usta-steps mt-4">
          {steps.map((step, index) => {
            const body = <><span className={cn("usta-step-mark", step.done && "is-done")} aria-hidden>{step.done ? <CheckCircle2 className="h-5 w-5" /> : index + 1}</span><span className="usta-step-label">{step.label}</span><span className="usta-step-value">{step.value}</span>{step.href ? <ChevronRight className="h-4 w-4 shrink-0" aria-hidden /> : null}</>;
            return <li key={step.label}>{step.href ? <Link className="usta-step is-link" href={step.href}>{body}</Link> : <div className={cn("usta-step", !step.done && "is-locked")}>{body}</div>}</li>;
          })}
        </ol>
      </article>
      {application ? (
        <details className="premium-card usta-application-info">
          <summary>Başvuru bilgilerim</summary>
          <dl>
            {[
              ["Ad Soyad", application.fullName],
              ["Telefon", application.phone],
              ["Hizmet", application.category],
              ["İlçe", application.district],
              ["Başvuru tarihi", formatApplicationDate(application.createdAt)],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </details>
      ) : null}
    </section>
  );
}

export function ProviderSummaryCard({
  description,
  href,
  icon: Icon,
  label,
  value,
}: SummaryCardProps) {
  return (
    <Link
      className="premium-card-hover group relative overflow-hidden rounded-lg border border-[rgba(255,138,0,0.24)] bg-white p-5 shadow-[var(--shadow-card)] transition-all hover:border-[rgba(255,138,0,0.62)] hover:shadow-[var(--shadow-elevated)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-orange)] focus:ring-offset-2"
      href={href}
    >
      <span className="absolute inset-x-0 top-0 h-1 bg-[var(--brand-orange)]" aria-hidden />
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 cursor-default select-none">
          <p className="text-xs font-medium uppercase text-[var(--brand-orange-dark)]">
            {label}
          </p>
          <p className="mt-3 text-2xl font-semibold leading-tight text-[var(--brand-navy)]">
            {value}
          </p>
          <p className="mt-2 text-sm font-semibold leading-6 text-[var(--muted)]">
            {description}
          </p>
        </div>
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[var(--brand-orange-soft)] text-[var(--brand-orange-dark)] transition group-hover:bg-[var(--brand-orange)] group-hover:text-white">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export function ProviderProfileField({ label, value }: ProfileFieldProps) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-4 shadow-[var(--shadow-subtle)]">
      <p className="cursor-default select-none text-xs font-medium uppercase text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 cursor-default select-none break-words text-base font-semibold leading-6 text-[var(--brand-navy)]">
        {value}
      </p>
    </div>
  );
}

export function ProviderStatusBadge({
  children,
  tone = "green",
}: {
  children: ReactNode;
  tone?: ProviderDashboardStatusTone;
}) {
  const toneClasses: Record<ProviderDashboardStatusTone, string> = {
    green:
      "border-[rgba(23,116,95,0.22)] bg-[var(--trust-green-soft)] text-[var(--trust-green)]",
    orange:
      "border-[rgba(255,138,0,0.25)] bg-[var(--brand-orange-soft)] text-[var(--brand-orange-dark)]",
    red: "border-red-200 bg-red-50 text-red-700",
    muted: "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]",
  };

  return (
    <span
      className={cn(
        "inline-flex min-h-8 max-w-full items-center rounded-full border px-2.5 py-1 text-xs font-medium leading-4",
        toneClasses[tone],
      )}
    >
      {children}
    </span>
  );
}

export function ProviderRequestsEmptyState() {
  return (
    <div
      className="rounded-lg border border-dashed border-[rgba(255,138,0,0.38)] bg-[linear-gradient(180deg,#ffffff_0%,#fffaf3_100%)] p-8 text-center"
      role="status"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-[var(--brand-orange-soft)] text-[var(--brand-orange-dark)]">
        <Inbox className="h-6 w-6" aria-hidden />
      </div>
      <h2 className="mt-5 text-xl font-bold text-[var(--brand-navy)]">
        Henüz gelen talep bulunmuyor.
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm font-semibold leading-6 text-[var(--muted)]">
        Müşteri talepleri usta hesabına bağlandığında burada sırayla görünecek. Bu sırada profil bilgilerini ve uygunluk durumunu güncel tutabilirsin.
      </p>
      <Button className="mt-5 w-full sm:w-fit" href={appRoutes.providerDashboardProfile} variant="secondary">
        Profilini kontrol et
      </Button>
    </div>
  );
}

export function ProviderDashboardRestrictedAreaEmptyState() {
  return (
    <section
      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-[var(--shadow-card)] sm:p-8"
      role="status"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-md bg-[var(--brand-orange-soft)] text-[var(--brand-orange-dark)]">
        <BadgeCheck className="h-6 w-6" aria-hidden />
      </div>
      <h2 className="mt-5 text-2xl font-bold leading-tight text-[var(--brand-navy)]">
        Bu alan usta hesaplarına özeldir
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-sm font-semibold leading-6 text-[var(--muted)]">
        Usta olarak kayıt olmak için başvuru yapabilirsin.
      </p>
      <Button className="mt-6 w-full sm:w-fit" href={appRoutes.providerApplication}>
        Usta Başvurusu Yap
      </Button>
    </section>
  );
}

export const providerDashboardIcons = {
  eye: Eye,
  inbox: Inbox,
  payment: CreditCard,
  shield: ShieldCheck,
  star: Star,
  user: UserRound,
  wallet: WalletCards,
};
