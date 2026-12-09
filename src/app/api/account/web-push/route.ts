import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getServerAuthContext } from "@/services/auth/server";
import { MAX_TOKENS_PER_USER } from "@/services/notifications/push";
import { isAllowedPushEndpoint, validSubscription, webPushKeys } from "@/services/notifications/web-push";

export const dynamic = "force-dynamic";

type SubsTable = {
  upsert: (row: Record<string, unknown>, options: { onConflict: string }) => Promise<{ error: unknown }>;
  select: (columns: string) => { eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => Promise<{ data: { endpoint: string }[] | null }> } };
  delete: () => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<{ error: unknown }> }; in: (k: string, v: string[]) => Promise<unknown> };
};

function table() {
  const db = createSupabaseServiceRoleClient();
  return db ? (db.from("web_push_subscriptions" as never) as unknown as SubsTable) : null;
}

// Tarayıcıyı oturumdaki kullanıcı için bildirime abone eder. Uç nokta yalnızca bilinen tarayıcı
// bildirim servisleri olabilir; aynı uç nokta başka hesaba bağlıysa yeni sahibine taşınır.
async function handlePOST(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!webPushKeys()) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  const limited = await commerceRateLimit(request, "account.web-push", 20, 60 * 60_000, user.id);
  if (limited) return limited;
  const subscription = validSubscription(await request.json().catch(() => null));
  if (!subscription) return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  const subs = table();
  if (!subs) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  const { error } = await subs.upsert({ endpoint: subscription.endpoint, p256dh: subscription.p256dh, auth: subscription.auth, user_id: user.id, last_seen_at: new Date().toISOString() }, { onConflict: "endpoint" });
  if (error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  const { data } = await subs.select("endpoint").eq("user_id", user.id).order("last_seen_at", { ascending: false });
  const extra = (data ?? []).slice(MAX_TOKENS_PER_USER).map(row => row.endpoint);
  if (extra.length) await subs.delete().in("endpoint", extra);
  return NextResponse.json({ ok: true });
}

async function handleDELETE(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "account.web-push", 20, 60 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  if (!isAllowedPushEndpoint(endpoint)) return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  const subs = table();
  if (!subs) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  await subs.delete().eq("endpoint", endpoint).eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}

export const POST = withCommerceApi(handlePOST);
export const DELETE = withCommerceApi(handleDELETE);
