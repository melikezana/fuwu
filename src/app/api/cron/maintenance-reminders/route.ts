import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { sendMaintenanceReminders, type DueMaintenanceReminder } from "@/services/notifications/push";

/** FUWU Home: günde bir pg_cron tetikler; vadesi gelen bakım hatırlatmaları veritabanında bir kez talep edilir. Tetikleyene yetki vermez. */
async function handlePOST(request: NextRequest) {
  const limited = await commerceRateLimit(request, "cron.maintenance-reminders", 6, 60_000);
  if (limited) return limited;
  const db = createSupabaseServiceRoleClient();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const { data, error } = await db.rpc("commerce_claim_due_maintenance_reminders" as never, { p_limit: 100 } as never);
  if (error) return NextResponse.json({ error: "reminders_failed" }, { status: 503 });
  const sent = await sendMaintenanceReminders((data ?? []) as DueMaintenanceReminder[]);
  return NextResponse.json({ sent }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = withCommerceApi(handlePOST);
