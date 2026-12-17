/**
 * Uygulama-içi tarayıcı (WhatsApp, Instagram, Facebook, Telegram, TikTok, X) tespiti.
 * Bu tarayıcılarda Face ID / parmak izi (passkey) ve e-posta bağlantısıyla giriş çalışmaz ya da yarım kalır;
 * kullanıcıyı Safari/Chrome'a yönlendirmek için kullanılır. Yalnızca istemcide anlamlıdır.
 */
export function detectInAppBrowser(userAgent: string = typeof navigator === "undefined" ? "" : navigator.userAgent): string | null {
  const ua = userAgent || "";
  if (/WhatsApp/i.test(ua)) return "WhatsApp";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "Facebook";
  if (/Telegram/i.test(ua)) return "Telegram";
  if (/TikTok|musical_ly|BytedanceWebview/i.test(ua)) return "TikTok";
  if (/Twitter|X11;.*XApp/i.test(ua) && !/Mozilla\/5\.0 \(X11; Linux/i.test(ua)) return "X";
  if (/Line\//i.test(ua)) return "LINE";
  // Android WebView (Chrome dışı gömülü tarayıcı): "; wv)" imzası.
  if (/; wv\)/i.test(ua) && /Android/i.test(ua)) return "uygulama içi tarayıcı";
  return null;
}

/** Face ID / parmak izi için kullanılamayacak ortam: passkey'ler uygulama-içi tarayıcıda açılmaz. */
export function passkeyBlockedBy(userAgent?: string) {
  return detectInAppBrowser(userAgent);
}
