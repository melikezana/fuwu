import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { sendAppointmentReminders, type DueReminder } from "@/services/notifications/push";

/**
 * Randevudan 1 saat önce iki tarafa hatırlatma. Veritabanı (pg_cron + pg_net) bu ucu 5 dakikada bir tetikler.
 * Uç gizli veri döndürmez ve tetikleyene bir yetki vermez: hangi siparişin, kime, bir kez bildirileceğine
 * yalnızca veritabanı (commerce_claim_due_reminders, service_role) karar verir. Erken tetiklemek yalnızca
 * zaten sırası gelmiş hatırlatmayı birkaç dakika önce gönderir.
 */
async function handlePOST(request: NextRequest) {
  const limited = await commerceRateLimit(request, "cron.order-reminders", 6, 60_000);
  if (limited) return limited;
  const db = createSupabaseServiceRoleClient();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const { data, error } = await db.rpc("commerce_claim_due_reminders" as never, { p_limit: 50 } as never);
  if (error) return NextResponse.json({ error: "reminders_failed" }, { status: 503 });
  const sent = await sendAppointmentReminders((data ?? []) as DueReminder[]);
  return NextResponse.json({ sent }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
