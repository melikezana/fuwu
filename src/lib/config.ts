// Ortam değişkenleri derleme anında gömülür (yalnızca EXPO_PUBLIC_ ile başlayanlar).
// Değerler web sitesindeki NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY ile aynıdır.
// Proje adresi herkese açıktır (anahtar değildir); anahtar yoksa uygulama yine demo modunda açılır.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || "https://bjhyisomjadirdchruix.supabase.co";
export const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "https://www.fuwu.com.tr").replace(/\/+$/, "");

/** Supabase bağlı değilse uygulama örnek katalogla "demo modunda" açılır; gerçek sipariş alınmaz. */
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const SUPPORT_EMAIL = "fuwuhizmet@gmail.com";
