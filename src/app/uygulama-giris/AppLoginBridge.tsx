"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { Container } from "@/components/ui/Container";

const APP_SCHEME = "fuwu://giris";

/** Yalnızca beklenen biçimdeki değerler uygulamaya iletilir; başka parametre taşınmaz. */
function appLink(search: string): { href: string; error: string | null } {
  const params = new URLSearchParams(search);
  const code = params.get("code") ?? "";
  const error = (params.get("error_description") || params.get("error") || "").slice(0, 160);
  const target = new URLSearchParams();
  if (/^[A-Za-z0-9._~-]{8,256}$/.test(code)) target.set("code", code);
  else if (error) target.set("error", error);
  const query = target.toString();
  return { href: query ? `${APP_SCHEME}?${query}` : APP_SCHEME, error: code ? null : error || null };
}

// İlk okumadaki adres saklanır: kod adres çubuğundan silindikten sonra da düğme doğru bağlantıyı gösterir.
let capturedSearch: string | null = null;
const readSearch = () => (capturedSearch ??= window.location.search);
const noSubscription = () => () => {};

export function AppLoginBridge() {
  const search = useSyncExternalStore(noSubscription, readSearch, () => null);
  const link = search === null ? null : appLink(search);

  useEffect(() => {
    if (!link) return;
    // Kod adres çubuğunda ve geçmişte kalmasın.
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    // Yalnızca geçerli bir giriş koduyla uygulamaya yönlendirilir; düz ziyarette (kodsuz) boşuna uygulama
    // açılmaya çalışılmaz (tarayıcı engeller, iOS'ta uygulama yoksa "sayfa açılamıyor" uyarısı çıkar).
    if (!link.error && link.href !== APP_SCHEME) window.location.replace(link.href);
  }, [link?.href, link?.error]); // eslint-disable-line react-hooks/exhaustive-deps -- yalnızca bağlantı değişince

  return (
    <div className="commerce-page">
      <Container className="home-container">
        <section className="commerce-panel" style={{ maxWidth: 520, margin: "48px auto", textAlign: "center" }} aria-live="polite">
          <Smartphone aria-hidden size={36} />
          <h1>FUWU uygulaması açılıyor…</h1>
          {link?.error ? (
            <p>Bağlantının süresi dolmuş ya da daha önce kullanılmış. Uygulamaya dönüp yeni bir giriş kodu iste.</p>
          ) : (
            <p>Uygulama açılmadıysa aşağıdaki düğmeye dokun. Bu bağlantıyı giriş yapmak istediğin telefonda, FUWU uygulamasının yüklü olduğu cihazda açmalısın.</p>
          )}
          {link && <a className="commerce-button" href={link.href}>Uygulamada aç</a>}
          <p className="commerce-help">Bilgisayardaysan: e-postadaki 6 haneli kodu uygulamadaki giriş ekranına yazabilirsin.</p>
        </section>
      </Container>
    </div>
  );
}
