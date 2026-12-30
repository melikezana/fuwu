import { supabase } from "./supabase";
import type { SecretaryExtra, SecretaryThread } from "./secretary";
import type { Order } from "./types";

/**
 * Sekreter kartının siparişler dışındaki verisi: ek iş önerileri ve okunmamış sipariş mesajları.
 * İkisi de müşterinin kendi oturumuyla okunur (RLS yalnızca sipariş taraflarına izin verir); hiçbir şey yazılmaz.
 * Okunamayan parça boş döner: kart yine siparişlerden kurulur, uydurma not üretilmez.
 */
export async function loadSecretaryExtras(orders: Order[]): Promise<{ extras: SecretaryExtra[]; threads: SecretaryThread[] }> {
  if (!supabase) return { extras: [], threads: [] };
  const inProgress = orders.filter((order) => order.status === "IN_PROGRESS").map((order) => order.id);
  const [extras, inbox] = await Promise.all([
    inProgress.length
      ? supabase.from("order_scope_changes").select("order_id,extra_minor").in("order_id", inProgress).eq("status", "proposed").then((r) => (r.error ? [] : ((r.data ?? []) as SecretaryExtra[])), () => [] as SecretaryExtra[])
      : Promise.resolve([] as SecretaryExtra[]),
    supabase.rpc("order_chat_inbox").then((r) => (r.error || !Array.isArray(r.data) ? [] : (r.data as (SecretaryThread & { side?: string })[]).filter((row) => row.side === "customer")), () => [] as SecretaryThread[]),
  ]);
  return { extras, threads: inbox };
}
