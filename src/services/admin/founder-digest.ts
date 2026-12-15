import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Kurucu sabah özeti: son 24 saatin tek paragraflık durumu. Kişisel veri yok; yalnızca sayılar.
 * Veriyi service role okur (cron), metni notifyAdmins zil + anlık bildirim olarak iletir.
 */
export type DigestCounts = {
  pendingApplications: number;
  newOrders: number;
  completedOrders: number;
  providerCancellations: number;
  openCases: number;
  newUsers: number;
  publishedProviders: number;
};

type CountResult = PromiseLike<{ count: number | null; error: unknown }>;
async function count(query: CountResult) {
  const { count: value, error } = await query;
  return error ? 0 : (value ?? 0);
}

export async function collectDigestCounts(db: SupabaseClient, now = new Date()): Promise<DigestCounts> {
  const since = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  // Tablo adları üretilmiş tiplerde tam olmadığından sorgular tip dışı kurulur; yalnızca sayım (head) yapılır.
  const from = (table: string) => (db as unknown as { from: (t: string) => { select: (c: string, o: { count: "exact"; head: true }) => Record<string, (...args: unknown[]) => unknown> & CountResult } }).from(table).select("id", { count: "exact", head: true });
  const q = (table: string, ...filters: Array<[string, ...unknown[]]>) => {
    let query: unknown = from(table);
    for (const [method, ...args] of filters) query = (query as Record<string, (...a: unknown[]) => unknown>)[method](...args);
    return query as CountResult;
  };
  const [pendingApplications, newOrders, completedOrders, providerCancellations, openCases, newUsers, publishedProviders] = await Promise.all([
    count(q("provider_applications", ["eq", "status", "pending"])),
    count(q("commerce_orders", ["gte", "created_at", since])),
    count(q("commerce_orders", ["gte", "updated_at", since], ["eq", "status", "COMPLETED"])),
    count(q("commerce_orders", ["gte", "updated_at", since], ["eq", "cancelled_by", "provider"])),
    count(q("trust_safety_cases", ["in", "status", ["open", "reopened"]])),
    count(q("profiles", ["gte", "created_at", since])),
    count(q("providers", ["eq", "is_approved", true], ["eq", "is_active", true])),
  ]);
  return { pendingApplications, newOrders, completedOrders, providerCancellations, openCases, newUsers, publishedProviders };
}

export function digestText(c: DigestCounts) {
  const parts = [
    `Son 24 saat: ${c.newOrders} yeni sipariş, ${c.completedOrders} tamamlanan, ${c.newUsers} yeni kullanıcı.`,
    c.pendingApplications ? `${c.pendingApplications} usta başvurusu onay bekliyor.` : "Bekleyen usta başvurusu yok.",
    `${c.publishedProviders} usta yayında.`,
  ];
  if (c.providerCancellations) parts.push(`${c.providerCancellations} usta iptali var; Rescue devrede.`);
  if (c.openCases) parts.push(`${c.openCases} açık destek kaydı incelenmeyi bekliyor.`);
  return parts.join(" ");
}

/** Günün en önemli sayfası: bekleyen başvuru varsa başvurular, açık kayıt varsa destek, yoksa panel. */
export function digestPath(c: DigestCounts) {
  if (c.pendingApplications) return "/admin/provider-applications";
  if (c.openCases) return "/admin/support";
  return "/admin";
}
