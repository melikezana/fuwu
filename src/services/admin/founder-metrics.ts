import { getServerAuthContext } from "@/services/auth/server";
import { hasAdminRole } from "@/services/auth/constants";

/**
 * Kurucu paneli: gerçek tablolardan hesaplanan metrikler (admin_founder_metrics). Veri yoksa 0, ölçülmeyen kalem null.
 * Bozuk ya da bilinmeyen yanıt null döner; panel "okunamadı" der, asla uydurma sayı göstermez.
 */
export type NamedCount = { total: number } & Record<string, string | number>;
export type FounderMetrics = {
  version: 1;
  days: number;
  users: { customers_registered: number; providers_registered: number; providers_verified: number; customers_active: number; providers_active: number };
  funnel: { events_daily: { day: string; events: number }[]; events: Record<string, number>; bookings_started: number; bookings_confirmed: number; services_completed: number; cancelled: number; disputed: number; repeat_customers: number; completed_customers: number };
  demand: { by_district: { district: string; total: number }[]; by_service: { service: string; total: number }[]; ai_demand: { category: string; total: number }[] };
  money: { gmv_minor: number; commission_minor: number; processor_fee_minor: number; pay_at_door_share: number; contribution_per_order_minor: number | null; ai_cost_minor: number | null; ad_spend_minor: number | null; cac_minor: number | null };
  timing: { avg_minutes_to_confirm: number | null; avg_minutes_departure_to_start: number | null };
};

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const count = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const countOrNull = (value: unknown) => value === null || count(value);

export function parseFounderMetrics(data: unknown): FounderMetrics | null {
  if (!record(data) || data.version !== 1 || !count(data.days) || !record(data.users) || !record(data.funnel) || !record(data.demand) || !record(data.money) || !record(data.timing)) return null;
  const users = data.users, funnel = data.funnel, money = data.money, timing = data.timing, demand = data.demand;
  if (!["customers_registered", "providers_registered", "providers_verified", "customers_active", "providers_active"].every(key => count(users[key]))) return null;
  if (!["bookings_started", "bookings_confirmed", "services_completed", "cancelled", "disputed", "repeat_customers", "completed_customers"].every(key => count(funnel[key]))) return null;
  if (!Array.isArray(funnel.events_daily) || !record(funnel.events)) return null;
  if (!["gmv_minor", "commission_minor", "processor_fee_minor", "pay_at_door_share"].every(key => count(money[key]))) return null;
  // Katkı negatif olabilir (pilotta komisyon %0 iken işlemci ücreti > 0): tam sayı yeter, işaret serbest.
  if (!(money.contribution_per_order_minor === null || Number.isInteger(money.contribution_per_order_minor))) return null;
  if (!["ai_cost_minor", "ad_spend_minor", "cac_minor"].every(key => countOrNull(money[key]))) return null;
  if (!["avg_minutes_to_confirm", "avg_minutes_departure_to_start"].every(key => timing[key] === null || typeof timing[key] === "number")) return null;
  if (!["by_district", "by_service", "ai_demand"].every(key => Array.isArray(demand[key]))) return null;
  return data as unknown as FounderMetrics;
}

export type AiUsageSummary = { calls: number; input_tokens: number; output_tokens: number; cached_input_tokens: number; cost_micro_usd: number | null; priced: boolean; unpriced_calls: number; by_model: { model: string; calls: number; tokens: number }[] };
/** Yapay zekâ kullanımı: token toplamları; fiyat app_settings.ai_model_prices ile girilmişse maliyet. Okunamazsa null. */
export async function getAiUsage(days = 30): Promise<AiUsageSummary | null> {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return null;
  try {
    const { data, error } = await supabase.rpc("admin_ai_usage" as never, { p_days: days } as never).abortSignal(AbortSignal.timeout(8000));
    const raw: unknown = data;
    if (error || !record(raw)) return null;
    const ok = ["calls", "input_tokens", "output_tokens", "cached_input_tokens", "unpriced_calls"].every(key => count(raw[key])) && typeof raw.priced === "boolean" && (raw.cost_micro_usd === null || count(raw.cost_micro_usd)) && Array.isArray(raw.by_model);
    return ok ? (raw as unknown as AiUsageSummary) : null;
  } catch { return null; }
}

export type ProviderCancellationRow = { provider_id: string; provider_name: string; cancelled: number; completed: number };
/** Sık iptal eden ustalar (son 90 gün); yalnızca admin. Okunamazsa boş liste (panel "henüz veri yok" der). */
export async function getProviderCancellations(days = 90): Promise<ProviderCancellationRow[]> {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return [];
  try {
    const { data, error } = await supabase.rpc("admin_provider_cancellations" as never, { p_days: days } as never).abortSignal(AbortSignal.timeout(8000));
    if (error || !Array.isArray(data)) return [];
    return (data as unknown[]).filter((row): row is ProviderCancellationRow => record(row) && typeof row.provider_id === "string" && typeof row.provider_name === "string" && count(row.cancelled) && count(row.completed));
  } catch { return []; }
}

export async function getFounderMetrics(days = 30): Promise<FounderMetrics | null> {
  const { supabase, user, profile } = await getServerAuthContext();
  if (!supabase || !user || !hasAdminRole(profile)) return null;
  try {
    const { data, error } = await supabase.rpc("admin_founder_metrics" as never, { p_days: days } as never).abortSignal(AbortSignal.timeout(8000));
    return error ? null : parseFounderMetrics(data);
  } catch {
    return null;
  }
}
