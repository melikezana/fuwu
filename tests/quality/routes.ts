// Herkese açık sayfalar ve test genişlikleri. Yeni bir herkese açık sayfa eklenince buraya da eklenir;
// layout.spec.ts bu listedeki her sayfayı her genişlikte ve her tarayıcı motorunda denetler.
export const PUBLIC_ROUTES = [
  "/",
  "/services",
  "/services/musluk-montaji",
  "/services/musluk-montaji/kadikoy",
  "/providers",
  "/ornek-profiller",
  "/request",
  "/login",
  "/provider-application",
  "/waitlist",
  "/sss",
  "/guven",
  "/hakkimizda",
  "/iletisim",
  "/uygulama-giris",
  "/hesap-silme",
  "/kvkk",
  "/gizlilik",
  "/kullanim-sartlari",
  "/cerez-politikasi",
  "/mesafeli-hizmet-sozlesmesi",
  "/on-bilgilendirme-formu",
] as const;

/** Telefon (320–430), tablet (768–1024), dizüstü ve masaüstü (1280–2560). */
export const WIDTHS = [320, 360, 375, 390, 393, 414, 430, 768, 820, 1024, 1280, 1440, 1920, 2560] as const;

/** Görsel regresyon temeli alınan sayfalar ve genişlikler (yalnızca Chromium). */
export const VISUAL_ROUTES = ["/", "/services", "/services/musluk-montaji", "/login", "/provider-application", "/guven", "/sss"] as const;
export const VISUAL_WIDTHS = [375, 768, 1440] as const;

export const slug = (route: string) => (route === "/" ? "home" : route.slice(1).replace(/[^a-z0-9]+/gi, "-"));
