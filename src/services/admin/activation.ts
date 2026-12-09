import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getAdminAccess } from "@/services/admin";

/**
 * Usta aktivasyonu: onaylı ve aktif olduğu hâlde hiç satılabilir hizmeti olmayan ustalar.
 * Arz tarafındaki en büyük kayıp burada olur (onaylanan usta mağazasını kurmazsa müşteri onu göremez).
 * Yalnızca admin; telefon yalnızca admin ekranında, hazır hatırlatma mesajı için kullanılır.
 */
export type ActivationRow = { id: string; name: string; phone: string | null; approvedDays: number; lastActiveDays: number | null };

export const STORE_SETUP_URL = "https://www.fuwu.com.tr/provider-dashboard/store";

export function activationMessage(name: string) {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return `Merhaba${first ? ` ${first}` : ""}, FUWU'da hesabın onaylı. Müşterilerin seni bulup randevu alabilmesi için hizmetlerini ve fiyatlarını eklemen yeterli. Fuwi'ye ne iş yaptığını, fiyatını ve çalıştığın ilçeleri tek cümleyle yaz; mağazanı o kursun: ${STORE_SETUP_URL}`;
}

/** wa.me ülke koduyla ister: 0532… / 532… / +90532… → 90532… */
export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `9${digits}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

const days = (iso: string | null, now: number) => (iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000)) : null);

export function buildActivationQueue(providers: { id: string; name: string; phone: string | null; created_at: string; last_active_at: string | null }[], offeringProviderIds: string[], now = Date.now()): ActivationRow[] {
  const withOffers = new Set(offeringProviderIds);
  return providers
    .filter(p => !withOffers.has(p.id))
    .map(p => ({ id: p.id, name: p.name, phone: p.phone, approvedDays: days(p.created_at, now) ?? 0, lastActiveDays: days(p.last_active_at, now) }))
    .sort((a, b) => b.approvedDays - a.approvedDays)
    .slice(0, 50);
}

export async function getActivationQueue(): Promise<{ rows: ActivationRow[]; error: boolean }> {
  const access = await getAdminAccess();
  if (!access.ok) return { rows: [], error: true };
  const db = createSupabaseServiceRoleClient();
  if (!db) return { rows: [], error: true };
  try {
    const [providers, offerings] = await Promise.all([
      db.from("providers").select("id,name,phone,created_at,last_active_at").eq("is_active", true).eq("is_approved", true).limit(500).abortSignal(AbortSignal.timeout(8000)),
      db.from("provider_service_offerings").select("provider_id").eq("is_active", true).limit(5000).abortSignal(AbortSignal.timeout(8000)),
    ]);
    if (providers.error || offerings.error) return { rows: [], error: true };
    return { rows: buildActivationQueue(providers.data ?? [], (offerings.data ?? []).map(row => row.provider_id as string)), error: false };
  } catch {
    return { rows: [], error: true };
  }
}
