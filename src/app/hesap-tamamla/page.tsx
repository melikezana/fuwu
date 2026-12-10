import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CompleteProfileForm } from "@/components/auth/CompleteProfileForm";
import { Container } from "@/components/ui/Container";
import { appRoutes } from "@/lib/constants/navigation";
import { getSafeRedirectPath } from "@/lib/security";
import { getServerAuthContext } from "@/services/auth/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hesabını tamamla", robots: { index: false, follow: false } };

type State = { needs_name?: boolean } | null;

/** Telefonla ilk girişten sonra: ad soyad eksikse tek adımda tamamlanır, değilse doğrudan devam edilir. */
export default async function CompleteProfilePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const requested = getSafeRedirectPath((await searchParams).next ?? null, appRoutes.account);
  const next = requested.startsWith("/hesap-tamamla") ? appRoutes.account : requested;
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) redirect(`/login?next=${encodeURIComponent(`/hesap-tamamla?next=${next}`)}`);

  // Veritabanı güncellemesi henüz uygulanmamışsa ya da okunamazsa giriş asla bu adımda takılmaz.
  const { data, error } = await supabase.rpc("account_profile_state" as never);
  if (error || !(data as State)?.needs_name) redirect(next);

  return <section className="premium-login border-b border-[var(--border)]">
    <Container className="grid max-w-xl gap-6 py-10 sm:py-16">
      <header className="premium-login-intro">
        <p className="commerce-eyebrow">Son adım</p>
        <h1>Sana nasıl hitap edelim?</h1>
        <p>Numaran doğrulandı. Adını yaz, hemen başlayalım.</p>
      </header>
      <CompleteProfileForm next={next} />
    </Container>
  </section>;
}
