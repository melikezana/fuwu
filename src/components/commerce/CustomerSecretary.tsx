import type { SupabaseClient } from "@supabase/supabase-js";
import { trackingStatuses } from "@/lib/commerce/order-state";
import { buildCustomerAgenda, type CustomerExtra, type CustomerOrder, type CustomerReview, type CustomerThread } from "@/lib/fuwi/customer-secretary";
import { SecretaryCard } from "@/components/fuwi/SecretaryCard";
import { FuwiAsk } from "@/components/dashboard/FuwiAsk";
import { customerExamples } from "@/lib/fuwi/customer-assistant";

/**
 * Müşteri hesabının üstündeki sekreter kartı. Okuma müşterinin kendi oturumuyla yapılır (RLS): yalnızca kendi
 * siparişleri, kendi sipariş yazışmaları ve kendi siparişlerindeki ek iş önerileri. Hiçbir şey yazılmaz.
 * Siparişler okunamazsa kart görünmez; yanlış "bekleyen işin yok" demez.
 */
export async function CustomerSecretary({ supabase, userId, threads, reviews }: { supabase: SupabaseClient; userId: string; threads: unknown[]; reviews: CustomerReview[] }) {
  const orders = await supabase.from("commerce_orders").select("id,service_name,provider_name,starts_at,ends_at,status,expires_at,service_completed_at,customer_confirmed_at").eq("customer_id", userId).in("status", trackingStatuses).order("starts_at").limit(30);
  if (orders.error) return null;
  const list = (orders.data ?? []) as CustomerOrder[];
  const inProgress = list.filter(order => order.status === "IN_PROGRESS").map(order => order.id);
  // Ek iş önerisi okunamazsa not yazılmaz; sipariş sayfası öneriyi zaten gösterir.
  const extras = inProgress.length
    ? await supabase.from("order_scope_changes").select("order_id,extra_minor").in("order_id", inProgress).eq("status", "proposed").then(result => (result.error ? [] : (result.data ?? []) as CustomerExtra[]), () => [] as CustomerExtra[])
    : [];
  const mine = (threads as (CustomerThread & { side?: string })[]).filter(row => row.side === "customer");
  const agenda = buildCustomerAgenda({ now: new Date().getTime(), orders: list, extras, threads: mine, reviews });
  if (!agenda.notes.length && !list.length) return null;
  return <SecretaryCard agenda={agenda} emptyHelp="Ustan yazınca, ek iş önerince ya da randevun yaklaşınca ilk burada görürsün."><FuwiAsk endpoint="/api/customer/assistant" examples={customerExamples} placeholder="Ustam ne zaman gelir?" /></SecretaryCard>;
}
