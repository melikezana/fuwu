export type NavigationLink = {
  id: string;
  label: string;
  href: string;
};

export const appRoutes = {
  home: "/",
  providers: "/providers",
  login: "/login",
  waitlist: "/waitlist",
  request: "/request",
  catalog: "/services",
  orders: "/orders",
  orderTracking: "/order-tracking",
  account: "/account",
  accountApplications: "/account/applications",
  accountNotifications: "/account/notifications",
  accountRequests: "/dashboard/requests",
  dashboard: "/dashboard",
  dashboardRequests: "/dashboard/requests",
  providerApplication: "/provider-application",
  /** Usta başvurusu Fuwi sohbetinde: giriş → bilgiler → belgeler → Face ID. */
  providerChat: "/?fuwi=usta",
  providerDashboard: "/provider-dashboard",
  providerDashboardProfile: "/provider-dashboard/profile",
  providerDashboardPaymentInfo: "/provider-dashboard/payment-info",
  providerDashboardRequests: "/provider-dashboard/requests",
  providerDashboardMessages: "/provider-dashboard/messages",
  providerDashboardEarnings: "/provider-dashboard/earnings",
  providerDashboardReviews: "/provider-dashboard/reviews",
  providerDashboardNotifications: "/provider-dashboard/notifications",
  providerDashboardCalendar: "/provider-dashboard/calendar",
  providerDashboardDocuments: "/provider-dashboard/documents",
  providerDashboardTeam: "/provider-dashboard/team",
  services: "/services",
  about: "/hakkimizda",
  howItWorks: "/#how-it-works",
  trust: "/#trust",
  trustCenter: "/guven",
  faq: "/sss",
  contact: "/iletisim",
  kvkk: "/kvkk",
  privacy: "/gizlilik",
  terms: "/kullanim-sartlari",
  preInformation: "/on-bilgilendirme-formu",
  distanceContract: "/mesafeli-hizmet-sozlesmesi",
  cookies: "/cerez-politikasi",
  adminDashboard: "/admin",
} as const;

export function buildLoginRedirectUrl(nextPath: string) {
  const normalizedNextPath = nextPath.startsWith("/") ? nextPath : `/${nextPath}`;

  return `${appRoutes.login}?next=${encodeURIComponent(normalizedNextPath)}`;
}

export const ctaLabels = {
  findProvider: "Usta Bul",
  login: "Giriş Yap",
  request: "Hizmetleri Keşfet",
  waitlist: "Bilgilendirme Tercihlerin",
  provider: "Usta Ol",
} as const;

export const navigationLinks: NavigationLink[] = [
  {
    id: "services",
    label: "Hizmetler",
    href: appRoutes.services,
  },
  {
    id: "providers",
    label: ctaLabels.findProvider,
    href: appRoutes.providers,
  },
  {
    id: "about",
    label: "Hakkımızda",
    href: appRoutes.about,
  },
  {
    id: "how-it-works",
    label: "Nasıl Çalışır?",
    href: appRoutes.howItWorks,
  },
  {
    id: "trust",
    label: "Neden FUWU?",
    href: appRoutes.trust,
  },
  {
    id: "contact",
    label: "İletişim",
    href: appRoutes.contact,
  },
];

export const footerLinks: NavigationLink[] = [
  {
    id: "providers",
    label: ctaLabels.findProvider,
    href: appRoutes.providers,
  },
  {
    id: "services",
    label: "Hizmetler",
    href: appRoutes.services,
  },
  {
    id: "about",
    label: "Hakkımızda",
    href: appRoutes.about,
  },
  {
    id: "how-it-works",
    label: "Nasıl İlerler?",
    href: appRoutes.howItWorks,
  },
  {
    id: "trust",
    label: "Neden FUWU?",
    href: appRoutes.trust,
  },
  {
    id: "provider-application",
    label: ctaLabels.provider,
    href: appRoutes.providerApplication,
  },
  {
    id: "contact",
    label: "İletişim",
    href: appRoutes.contact,
  },
  {
    id: "faq",
    label: "SSS",
    href: appRoutes.faq,
  },
];
