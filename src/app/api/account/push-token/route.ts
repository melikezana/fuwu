import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getServerAuthContext } from "@/services/auth/server";
import { MAX_TOKENS_PER_USER, PUSH_TOKEN_PATTERN } from "@/services/notifications/push";

export const dynamic = "force-dynamic";

type TokenTable = {
  upsert: (row: Record<string, unknown>, options: { onConflict: string }) => Promise<{ error: unknown }>;
  select: (columns: string) => { eq: (k: string, v: string) => { order: (c: string, o: { ascending: boolean }) => Promise<{ data: { token: string }[] | null }> } };
  delete: () => { eq: (k: string, v: string) => { eq: (k: string, v: string) => Promise<{ error: unknown }> }; in: (k: string, v: string[]) => Promise<unknown> };
};

function tokens() {
  const db = createSupabaseServiceRoleClient();
  return db ? (db.from("push_tokens" as never) as unknown as TokenTable) : null;
}

async function readToken(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const platform = body?.platform === "ios" || body?.platform === "android" ? body.platform : null;
  return { token: PUSH_TOKEN_PATTERN.test(token) ? token : null, platform };
}

// Cihazı oturumdaki kullanıcı için bildirime kaydeder. Aynı token başka hesaba bağlıysa (cihaz el
// değiştirdi / başka hesapla giriş) yeni sahibine taşınır; kullanıcı başına en fazla 10 cihaz tutulur.
async function handlePOST(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "account.push-token", 20, 60 * 60_000, user.id);
  if (limited) return limited;
  const { token, platform } = await readToken(request);
  if (!token || !platform) return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  const table = tokens();
  if (!table) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  const now = new Date().toISOString();
  const { error } = await table.upsert({ token, user_id: user.id, platform, last_seen_at: now }, { onConflict: "token" });
  if (error) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  const { data } = await table.select("token").eq("user_id", user.id).order("last_seen_at", { ascending: false });
  const extra = (data ?? []).slice(MAX_TOKENS_PER_USER).map(row => row.token);
  if (extra.length) await table.delete().in("token", extra);
  return NextResponse.json({ ok: true });
}

// Çıkışta cihaz bildirimden çıkarılır; yalnızca kendi token'ı silinebilir.
async function handleDELETE(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "account.push-token", 20, 60 * 60_000, user.id);
  if (limited) return limited;
  const { token } = await readToken(request);
  if (!token) return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  const table = tokens();
  if (!table) return NextResponse.json({ error: "service_unavailable" }, { status: 503 });
  await table.delete().eq("token", token).eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}

export const POST = withCommerceApi(handlePOST);
export const DELETE = withCommerceApi(handleDELETE);
