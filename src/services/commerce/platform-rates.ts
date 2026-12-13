import { cache } from "react";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";

/** Uzun vadeli varsayılanlar; ayar okunamazsa metinler bunları gösterir (Admin › Ayarlar). */
export const DEFAULT_RATES = { commission: 10, customerFee: 5 } as const;
export type PlatformRates = { commission: number; customerFee: number };

const percent = (value: unknown, fallback: number) => {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : fallback;
};

/**
 * Usta komisyonu ve müşteri hizmet bedeli (%) Admin › Ayarlar'dan gelir. Pilot dönemde 0 yapılırsa usta sayfası,
 * kazanç hesaplayıcı ve Fuwi "pilot dönemde komisyon / hizmet bedeli yok" der; ayar değişince metinler kendiliğinden döner.
 * Tutar hesabı yine sunucudaki commerce_quote'tadır; bu yalnızca anlatım içindir. Yalnızca sunucuda okunur.
 */
export const getPlatformRates = cache(async (): Promise<PlatformRates> => {
  const db = createSupabaseServiceRoleClient();
  if (!db) return { ...DEFAULT_RATES };
  const { data, error } = await db.from("app_settings").select("key,value").in("key", ["commission_rate", "customer_fee_rate"]).then(r => r, () => ({ data: null, error: true }));
  if (error || !Array.isArray(data)) return { ...DEFAULT_RATES };
  const read = (key: string) => (data as { key: string; value: unknown }[]).find(row => row.key === key)?.value;
  return { commission: percent(read("commission_rate"), DEFAULT_RATES.commission), customerFee: percent(read("customer_fee_rate"), DEFAULT_RATES.customerFee) };
});

export async function getProviderCommissionPercent() {
  return (await getPlatformRates()).commission;
}
