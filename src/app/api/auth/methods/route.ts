import { NextResponse } from "next/server";
import { isAuthSmsConfigured } from "@/lib/sms/availability";

export const dynamic = "force-dynamic";

/**
 * Uygulamanın giriş ekranı hangi yöntemi göstersin? SMS sağlayıcısı (NetGSM) bağlı değilken telefon kodu
 * hiç gitmez; uygulama e-postayla açılır, telefon sekmesi gizlenir. Gizli bilgi dönmez, yalnızca açık/kapalı.
 */
export function GET() {
  return NextResponse.json({ sms: isAuthSmsConfigured(), email: true }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
