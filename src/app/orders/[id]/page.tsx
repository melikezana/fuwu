import { notFound, redirect } from "next/navigation";
import { getServerAuthContext } from "@/services/auth/server";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { assertSandbox } from "@/lib/commerce/payment";
import { isSupabaseServiceRoleConfigured } from "@/lib/supabase/serviceRole";
import { isUuid } from "@/lib/utils/validation";
import type { CrewInfo } from "@/components/commerce/CrewDecision";
import { OrderView } from "@/components/commerce/OrderView";
import type { OrderFinance } from "@/lib/commerce/finance";
import type { CommerceOrder, OrderEvent } from "@/lib/commerce/types";
import { getReviewEligibility } from "@/services/reviews";
import { getRebookHref, getRescueHref } from "@/services/commerce/order-cards";
import type { OrderTrustData } from "@/components/commerce/OrderTrust";
export const dynamic = "force-dynamic";
export const metadata = { title: "Sipariş Takibi", robots: { index: false, follow: false } };
export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ siparis?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) redirect(buildLoginRedirectUrl(`/orders/${id}`));
  const { data: order, error } = await supabase.from("commerce_orders").select("*").eq("id", id).maybeSingle();
  if (error) return <div className="commerce-page"><p role="alert" className="commerce-notice">Siparişe şu anda ulaşılamıyor. Lütfen yeniden dene.</p></div>;
  if (!order) {
    // Ustanın ekibinden bu işe atanmış kişi: ücret ve müşteri kimliği olmadan, yalnızca saha adımlarıyla.
    const { data: crewView } = await supabase.rpc("crew_order_view" as never, { p_order_id: id } as never);
    const view = crewView as { order: CommerceOrder; events: OrderEvent[]; member_name: string } | null;
    if (!view?.order) notFound();
    const { data: crewTrust } = await supabase.rpc("commerce_order_trust", { p_order_id: id });
    const crewTrustData = crewTrust && typeof crewTrust === "object" && !Array.isArray(crewTrust) ? crewTrust as unknown as OrderTrustData : null;
    return <OrderView order={view.order} events={view.events} completionCode={null} isProvider isCrew crew={{ name: view.member_name, faceReady: true }} readOnly={false} paymentReady={false} finance={null} trust={crewTrustData} />;
  }
  const isCustomer = order.customer_id === user.id;
  // Tüm okumalar tek turda ve paralel: tüm kataloğu çekmek yerine yalnızca bu siparişin ustasına bakılır.
  const [{ data: events }, { data: provider }, { data: finance }, { data: review }, eligibility, rebookHref, rescueHref, trustResult] = await Promise.all([
    supabase.from("order_status_events").select("*").eq("order_id", id).order("created_at"),
    supabase.from("providers").select("id").eq("id", order.provider_id).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("commerce_order_finance", { p_order_id: id }),
    supabase.from("reviews").select("id").eq("order_id", order.id).eq("user_id", user.id).maybeSingle(),
    isCustomer ? getReviewEligibility(order.provider_id, supabase) : Promise.resolve([]),
    isCustomer && order.cancelled_by !== "provider" ? getRebookHref(supabase, order) : Promise.resolve(undefined),
    isCustomer && (order.cancelled_by === "provider" || order.status === "DISPUTED") ? getRescueHref(supabase, order).catch(() => `/services?district=${order.district_id}`) : Promise.resolve(undefined),
    // Karşılıklı doğrulama: okunamazsa kutu gizlenir, sipariş ekranı etkilenmez.
    supabase.rpc("commerce_order_trust", { p_order_id: id }),
  ]);
  const { data: crewData } = await supabase.rpc("commerce_order_crew" as never, { p_order_id: id } as never);
  const crewRaw = crewData && typeof crewData === "object" ? crewData as { name: unknown; face_ready: unknown; role?: unknown; adult_attested?: unknown; qualified?: unknown; decision?: unknown } : null;
  const roleOf = (v: unknown): CrewInfo["role"] => (v === "cirak" || v === "yardimci" ? v : "usta");
  const decisionOf = (v: unknown): CrewInfo["decision"] => (v === "pending" || v === "rejected" ? v : "approved");
  const crew: CrewInfo | null = crewRaw ? { name: String(crewRaw.name), faceReady: Boolean(crewRaw.face_ready), role: roleOf(crewRaw.role), adultAttested: Boolean(crewRaw.adult_attested), qualified: Boolean(crewRaw.qualified), decision: decisionOf(crewRaw.decision) } : null;
  const trust = !trustResult.error && trustResult.data && typeof trustResult.data === "object" && !Array.isArray(trustResult.data) ? trustResult.data as unknown as OrderTrustData : null;
  let paymentReady = false; try { assertSandbox(); paymentReady = isSupabaseServiceRoleConfigured; } catch { /* Sandbox is explicitly unavailable. */ }
  return <OrderView order={order} events={events ?? []} completionCode={null} isProvider={Boolean(provider) && order.customer_id !== user.id} readOnly={order.customer_id !== user.id && !provider} paymentReady={paymentReady} finance={finance as unknown as OrderFinance | null} hasReview={Boolean(review)} reviewEligible={eligibility.some(source => source.kind === "order" && source.id === order.id)} trust={trust} rebookHref={rebookHref} rescueHref={rescueHref} placed={query.siparis === "alindi"} crew={crew} />;
}
