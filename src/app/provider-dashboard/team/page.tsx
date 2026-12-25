import Link from "next/link";
import { redirect } from "next/navigation";
import { ProviderDashboardShell } from "@/components/dashboard/ProviderDashboardUI";
import { ProviderPasskeys } from "@/components/dashboard/ProviderPasskeys";
import { ProviderTeam } from "@/components/dashboard/ProviderTeam";
import { appRoutes, buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { getServerAuthContext } from "@/services/auth/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ekip ve Face ID | Usta Paneli", robots: { index: false, follow: false } };

/**
 * Ekip ve Face ID (TaskRabbit "Teams" ve Uber "Real-Time ID Check" kalıbı): usta kendi telefonlarını kaydeder,
 * ekibindekileri (çırak / kalfa) davet eder; her ekip üyesi kendi hesabıyla katılıp kendi telefonunda Face ID kaydeder.
 * İş atandığında müşteri gelecek kişinin adını görür; işe başlarken yalnızca o kişinin yüzü kabul edilir.
 */
export default async function ProviderTeamPage() {
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) redirect(buildLoginRedirectUrl(appRoutes.providerDashboardTeam));
  const { data: provider } = await supabase.from("providers").select("name,is_active").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const shell = (children: React.ReactNode) => (
    <ProviderDashboardShell active="team" title="Ekip ve Face ID" description="Telefonlarını Face ID için kaydet; çırak ya da kalfanı ekibine ekle. Her kişi kendi telefonuyla doğrulanır, müşteri kimin geleceğini görür." providerName={provider?.name ?? undefined} statusLabel={provider ? (provider.is_active ? "Usta hesabın aktif" : "Hesap pasif") : "Usta profili bekleniyor"} statusTone={provider?.is_active ? "green" : "orange"}>
      {children}
    </ProviderDashboardShell>
  );

  if (!provider) {
    return shell(<section className="commerce-panel"><h2>Önce usta profili</h2><p>Face ID ve ekip için onaylı bir usta profili gerekir. Başvurunu tamamla; onaylanınca burası açılır.</p><Link className="commerce-button" href={appRoutes.providerApplication}>Başvuruya git</Link></section>);
  }

  return shell(<div className="grid gap-5">
    <ProviderPasskeys />
    <ProviderTeam />
    <section className="commerce-panel" aria-labelledby="team-how">
      <h2 id="team-how">Nasıl işler?</h2>
      <ol className="commerce-steps">
        <li><strong>Telefonunu ekle.</strong> Yola çıkarken ve kapıda Face ID (ya da parmak izi) ile doğrularsın; şifre yok, kod yok.</li>
        <li><strong>Ekibini davet et.</strong> Davet bağlantısı 72 saat geçerli ve tek kullanımlık; kişi kendi FUWU hesabıyla katılır, kendi telefonunu ekler.</li>
        <li><strong>İşi ata.</strong> Sipariş sayfasında &quot;Bu işe kim gidecek?&quot; diye seçersin; müşteri gelecek kişinin adını görür, bildirim alır.</li>
        <li><strong>Kapıda doğrulama.</strong> Yalnızca atanan kişinin yüzü kabul edilir; ücret ve hak ediş ekip üyesine görünmez.</li>
      </ol>
    </section>
  </div>);
}
