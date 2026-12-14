import { after } from "next/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";

/**
 * Ürün analitiği (birinci taraf). Standart olay adları; kişisel veri yok: yalnızca rol, kategori, ilçe, sipariş kimliği,
 * kaynak. Adres, kimlik, mesaj, parola, ödeme bilgisi buraya hiçbir zaman gelmez (allowlist). Yazma service_role ile
 * sunucuda yapılır ve isteği bekletmez; hata akışı etkilemez. Admin kurucu paneli admin_founder_metrics ile okur.
 */
export const PRODUCT_EVENTS = [
  "signup_started", "signup_completed", "category_viewed", "ai_diagnosis_started", "ai_diagnosis_completed", "provider_viewed",
  "booking_started", "booking_confirmed", "booking_cancelled", "service_completed", "price_change_requested", "price_change_approved",
  "support_requested", "provider_onboarding_completed",
] as const;
export type ProductEvent = (typeof PRODUCT_EVENTS)[number];
/** İstemciden (tarayıcı / uygulama) bildirilebilen olaylar; sipariş ve para olayları yalnızca sunucudan yazılır. */
export const CLIENT_PRODUCT_EVENTS: ProductEvent[] = ["signup_started", "category_viewed", "ai_diagnosis_started", "provider_viewed", "booking_started"];

export type ProductEventRole = "anonymous" | "customer" | "provider" | "admin";
export type ProductEventInput = { event: ProductEvent; role?: ProductEventRole; userId?: string | null; orderId?: string | null; category?: string | null; district?: string | null; source?: string | null };

const clean = (value: unknown, max: number) => {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
  return text || null;
};
const uuid = (value: unknown) => (typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null);

export function isProductEvent(value: unknown): value is ProductEvent {
  return typeof value === "string" && (PRODUCT_EVENTS as readonly string[]).includes(value);
}

/** Olayı sunucuda, yanıt gönderildikten sonra yazar. Yalnızca allowlist alanları geçer. */
export function trackProductEvent(input: ProductEventInput) {
  if (!isProductEvent(input.event)) return;
  const row = {
    event: input.event,
    actor_role: input.role ?? (input.userId ? "customer" : "anonymous"),
    user_id: uuid(input.userId) ,
    order_id: uuid(input.orderId),
    category: clean(input.category, 80),
    district: clean(input.district, 80),
    source: clean(input.source, 40),
  };
  const write = async () => {
    try {
      const db = createSupabaseServiceRoleClient();
      if (!db) return;
      await db.from("product_events" as never).insert(row as never);
    } catch { /* analitik yardımcıdır; akışı etkilemez */ }
  };
  try { after(write); } catch { void write(); }
}
