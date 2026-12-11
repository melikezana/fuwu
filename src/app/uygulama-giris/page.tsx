import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";
import { AppLoginBridge } from "./AppLoginBridge";

export const metadata: Metadata = createPageMetadata({
  title: "Uygulamada giriş | FUWU",
  description: "E-postandaki giriş bağlantısı FUWU uygulamasında açılır.",
  path: "/uygulama-giris",
  noIndex: true,
});

/**
 * Uygulamanın e-posta giriş köprüsü. E-postadaki bağlantı Supabase'de doğrulanınca buraya tek kullanımlık bir kodla
 * döner; sayfa kodu uygulamaya (fuwu://giris) iletir. Kod tek başına işe yaramaz: oturumu yalnızca bağlantıyı isteyen
 * telefondaki uygulama, kendinde sakladığı gizli doğrulayıcıyla (PKCE) açabilir. Bu sayfa kodu kullanmaz, saklamaz.
 */
export default function AppLoginBridgePage() {
  return <AppLoginBridge />;
}
