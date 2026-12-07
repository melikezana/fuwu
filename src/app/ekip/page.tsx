import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, MapPin, UsersRound } from "lucide-react";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { appointment, orderLabels } from "@/lib/commerce/display";
import type { OrderStatus } from "@/lib/commerce/types";
import { getServerAuthContext } from "@/services/auth/server";
import { invitePreview, membership, TeamError, teamMessages } from "@/services/trust/team";
import { ProviderPasskeys } from "@/components/dashboard/ProviderPasskeys";
import { JoinTeam, LeaveTeam } from "@/components/dashboard/JoinTeam";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ekip", robots: { index: false, follow: false } };

type CrewOrder = { id: string; service_name: string; provider_name: string; district_name: string; starts_at: string; status: OrderStatus };

// Usta ekibi üyesi (çırak / kalfa) sayfası: davetle katılma, kendi Face ID'si ve kendisine atanan işler.
export default async function TeamPage({ searchParams }: { searchParams: Promise<{ davet?: string }> }) {
  const { davet } = await searchParams;
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) redirect(buildLoginRedirectUrl(davet ? `/ekip?davet=${encodeURIComponent(davet)}` : "/ekip"));
  const { data: own } = await supabase.from("providers").select("id").eq("user_id", user.id).limit(1).maybeSingle();
  if (own && !davet) redirect("/provider-dashboard/profile#ekip");

  const member = await membership(user.id).catch(() => null);
  let invite: { name: string; provider: string } | null = null;
  let inviteError = "";
  if (davet && !member) {
    try { invite = await invitePreview(davet); } catch (error) { inviteError = teamMessages[error instanceof TeamError ? error.code : "service_unavailable"]; }
  }
  const { data: jobs } = member ? await supabase.rpc("crew_my_orders" as never) : { data: null };
  const orders = (Array.isArray(jobs) ? jobs : []) as CrewOrder[];

  return (
    <div className="commerce-page">
      <header className="commerce-page-header">
        <p className="commerce-eyebrow"><UsersRound size={16} aria-hidden /> FUWU EKİP</p>
        <h1>{member ? `${member.provider.name} ekibi` : "Usta ekibine katıl"}</h1>
        <p>{member ? `Merhaba ${member.name}. Sana atanan işler ve Face ID'n burada.` : "Ustanın gönderdiği davet bağlantısıyla ekibine katılırsın."}</p>
      </header>

      {!member && invite && davet && <JoinTeam token={davet} name={invite.name} provider={invite.provider} />}
      {!member && !invite && <section className="commerce-panel"><p role={inviteError ? "alert" : undefined} className={inviteError ? "commerce-error" : "commerce-help"}>{inviteError || "Bir ustanın ekibine katılmak için ustanın sana gönderdiği bağlantıyı aç."}</p></section>}

      {member && (
        <>
          <ProviderPasskeys crew />
          <section className="commerce-panel" aria-labelledby="crew-jobs">
            <h2 id="crew-jobs">Sana atanan işler</h2>
            {orders.length === 0 ? <p className="commerce-help">Şu anda sana atanmış bir iş yok. Ustan bir işi sana atadığında burada görürsün.</p> : (
              <ul className="crew-jobs">
                {orders.map(order => (
                  <li key={order.id}><Link href={`/orders/${order.id}`}><strong>{order.service_name}</strong><span><CalendarClock size={15} aria-hidden /> {appointment(order.starts_at)}</span><span><MapPin size={15} aria-hidden /> {order.district_name} · {orderLabels[order.status]}</span></Link></li>
                ))}
              </ul>
            )}
            <p className="commerce-help">İşe başlarken müşterinin kapısında Face ID ile doğrular, müşterinin verdiği kodu girersin. Ücret ve hak ediş bilgileri ustanda kalır.</p>
          </section>
          <LeaveTeam provider={member.provider.name} />
        </>
      )}
    </div>
  );
}
