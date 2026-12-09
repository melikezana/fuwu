import { NextRequest, NextResponse } from "next/server";

import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { ACCOUNT_DELETE_CONFIRMATION } from "@/lib/account/deletion";
import { logError, logInfo } from "@/lib/logger";
import { getRequestOrigin } from "@/lib/security/safeRedirect";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { getServerAuthContext } from "@/services/auth/server";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const CLOSED_BAN = "876000h"; // ~100 yıl: kapatılan hesapla yeniden oturum açılamaz.
const STORAGE_BUCKETS = ["provider-images", "provider-gallery"] as const;

type CloseResult = { ok?: boolean; mode?: "erase" | "retain"; error?: string; count?: number };

const messages: Record<string, string> = {
  active_orders: "Süren siparişin var. Hesabını silmeden önce siparişin tamamlanmalı ya da iptal edilmeli.",
  admin_account: "Yönetici hesapları uygulamadan silinemez. Destek ekibine yaz.",
  confirmation_required: "Onay alınamadı. Tekrar dene.",
  account_delete_unavailable: "Hesap silme şu anda yapılamıyor. Biraz sonra tekrar dene ya da destek ekibine yaz.",
};

async function removeStorage(admin: NonNullable<ReturnType<typeof createSupabaseServiceRoleClient>>, userId: string) {
  for (const bucket of STORAGE_BUCKETS) {
    const { data } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
    const paths = (data ?? []).filter((item) => item.name).map((item) => `${userId}/${item.name}`);
    if (paths.length) await admin.storage.from(bucket).remove(paths);
  }
}

async function handlePOST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== getRequestOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
  const limited = await commerceRateLimit(request, "account.delete", 5, 10 * 60_000, user.id);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== ACCOUNT_DELETE_CONFIRMATION) {
    return NextResponse.json({ error: "confirmation_required", message: messages.confirmation_required }, { status: 400, headers });
  }

  // Kimlik kaydını kapatmak sunucu anahtarı ister; yoksa hiçbir veriye dokunmadan durulur.
  const admin = createSupabaseServiceRoleClient();
  if (!admin) return NextResponse.json({ error: "account_delete_unavailable", message: messages.account_delete_unavailable }, { status: 503, headers });

  const { data, error } = await supabase.rpc("account_close_self" as never, { p_confirm: ACCOUNT_DELETE_CONFIRMATION } as never);
  const result = (data ?? {}) as CloseResult;
  if (error || !result.ok) {
    const code = result.error && messages[result.error] ? result.error : "account_delete_unavailable";
    if (code === "account_delete_unavailable") logError("Account closure RPC failed.", { code: error?.code ?? result.error ?? null });
    return NextResponse.json({ error: code, message: messages[code], count: result.count ?? null }, { status: code === "account_delete_unavailable" ? 503 : code === "admin_account" ? 403 : 409, headers });
  }

  await removeStorage(admin, user.id).catch((storageError: unknown) => logError("Account closure storage cleanup failed.", { message: String(storageError) }));
  // Bildirim token'ları kişisel veridir: kapatılan hesaba artık bildirim gitmez.
  await removePushTokens(admin, user.id).catch(() => logError("Account closure push token cleanup failed.", {}));

  let mode = result.mode ?? "retain";
  if (mode === "erase") {
    const erased = await admin.auth.admin.deleteUser(user.id);
    if (erased.error) {
      logError("Account erase fell back to closure.", { message: erased.error.message });
      mode = "retain";
    }
  }
  if (mode === "retain") {
    const closed = await admin.auth.admin.updateUserById(user.id, { ban_duration: CLOSED_BAN, user_metadata: {} });
    if (closed.error) {
      logError("Account closure ban failed.", { message: closed.error.message });
      return NextResponse.json({ error: "account_delete_unavailable", message: messages.account_delete_unavailable }, { status: 503, headers });
    }
  }

  await supabase.auth.signOut().catch(() => undefined);
  logInfo("Account closed.", { mode });
  return NextResponse.json({ ok: true, mode }, { headers });
}

export const POST = withCommerceApi(handlePOST);

async function removePushTokens(admin: unknown, userId: string) {
  const db = admin as { from: (name: string) => { delete: () => { eq: (k: string, v: string) => Promise<unknown> } } };
  await Promise.all([db.from("push_tokens").delete().eq("user_id", userId), db.from("web_push_subscriptions").delete().eq("user_id", userId)]);
}
