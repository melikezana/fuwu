import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { logWarn } from "@/lib/logger";
import { getServerAuthContext } from "@/services/auth/server";
import { TIME_OFF_MAX_DAYS, inTimeOffRange, isDayKey } from "@/lib/providers/time-off";

export const dynamic = "force-dynamic";

/**
 * Fuwi taslağının onayı: usta önizlemede gördüğü izin günlerini onaylayınca kayıt burada yapılır.
 * İstemciden gelen taslağa güvenilmez: işlem türü, gün biçimi, sayısı ve aralığı yeniden doğrulanır; usta kimliği
 * oturumdan alınır. Kayıt partner_add_time_off ile yapılır (yalnızca gün ekler; saatlere ve yayın incelemesine
 * dokunmaz, veritabanında sahiplik ve sınırlar bir kez daha denetlenir). Aynı onay tekrar gelirse gün yeniden eklenmez.
 */
async function handlePOST(request: NextRequest) {
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.assistant.confirm", 10, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const days: unknown[] = Array.isArray(body?.days) ? body.days : [];
  const now = new Date().getTime();
  if (body?.action !== "time_off" || days.length < 1 || days.length > TIME_OFF_MAX_DAYS || !days.every(day => isDayKey(day) && inTimeOffRange(day, now)) || new Set(days).size !== days.length) {
    return NextResponse.json({ error: "invalid_days" }, { status: 400 });
  }
  const { data: provider } = await supabase.from("providers").select("id").eq("user_id", user.id).maybeSingle();
  if (!provider) return NextResponse.json({ error: "provider_not_found" }, { status: 404 });
  const { data, error } = await (supabase as unknown as SupabaseClient).rpc("partner_add_time_off", { p_provider_id: provider.id, p_days: days });
  if (error) {
    logWarn("Fuwi time off confirm failed.", { code: error.code ?? null });
    const code = commerceDatabaseError(error);
    return NextResponse.json({ error: code }, { status: code === "forbidden" ? 403 : code === "rate_limit" ? 429 : code === "schema_missing" ? 503 : 409 });
  }
  for (const path of ["/provider-dashboard", "/provider-dashboard/calendar", "/providers", "/services"]) revalidatePath(path);
  revalidatePath("/providers/[id]", "page");
  const added = Array.isArray((data as { added?: unknown } | null)?.added) ? ((data as { added: unknown[] }).added.filter(isDayKey)) : [];
  return NextResponse.json({ ok: true, added }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
