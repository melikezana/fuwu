import Link from "next/link";
import { BellRing, ScanFace } from "lucide-react";
import { WebPushToggle } from "@/components/commerce/WebPushToggle";

/**
 * İş almaya hazırlık: kapıda takılmamak için Face ID'nin önceden kaydı ve yeni işten anında haberdar olmak için bildirim.
 * Face ID kayıtlıysa yalnızca bildirim satırı kalır.
 */
export function LaunchReadyCard({ hasFaceId }: { hasFaceId: boolean }) {
  return (
    <section className="commerce-panel" aria-labelledby="launch-ready-title">
      <h2 id="launch-ready-title">İşe hazır ol</h2>
      {!hasFaceId && (
        <div className="commerce-code" role="status">
          <h3><ScanFace size={18} aria-hidden /> Face ID / parmak izi kaydı</h3>
          <p>Müşterinin kapısında işe başlarken Face ID ile doğrulama isteriz. Kayıtlı telefonun yoksa işe başlayamazsın. Şimdi 30 saniyede ekle.</p>
          <Link className="commerce-button" href="/provider-dashboard/profile#face-id">Telefonumu ekle</Link>
        </div>
      )}
      <h3><BellRing size={18} aria-hidden /> Yeni işten anında haberdar ol</h3>
      <p className="commerce-help">Yeni randevu SMS ile de gelir. Bu telefonda bildirimleri aç; iPhone&apos;da önce Paylaş › Ana Ekrana Ekle ile FUWU&apos;yu ana ekrana ekle.</p>
      <WebPushToggle audience="provider" />
    </section>
  );
}
