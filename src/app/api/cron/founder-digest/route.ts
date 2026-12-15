import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { collectDigestCounts, digestPath, digestText } from "@/services/admin/founder-digest";
import { notifyAdmins } from "@/services/notifications/push";

/** Kurucu sabah özeti: pg_cron günde bir tetikler (09:00 İstanbul). Tetikleyene yetki vermez; yalnızca sayı taşır. */
async function handlePOST(request: NextRequest) {
  const limited = await commerceRateLimit(request, "cron.founder-digest", 3, 60_000);
  if (limited) return limited;
  const db = createSupabaseServiceRoleClient();
  if (!db) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const counts = await collectDigestCounts(db);
  notifyAdmins({ title: "FUWU sabah özeti", body: digestText(counts), path: digestPath(counts), event: "admin_daily_digest" });
  return NextResponse.json({ ok: true, counts }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = withCommerceApi(handlePOST);
