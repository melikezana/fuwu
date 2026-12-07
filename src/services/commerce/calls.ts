import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { logWarn } from "@/lib/logger";

// Uygulama numarasıyla arama (Martı TAG kalıbı): Netgsm Netsantral "Linkup" (çağrı bağlama).
// Santral önce arayanı çaldırır, açınca karşı tarafı arar; iki taraf da yalnızca FUWU santral numarasını görür.
// Gerçek numaralar yalnızca bu sunucu kodunda okunur; istemciye, loglara ve veritabanı kayıtlarına yazılmaz.
// Gerekli ortam değişkenleri: NETGSM_SANTRAL_USERNAME (santral/abone numarası), NETGSM_SANTRAL_PASSWORD (API alt kullanıcı şifresi),
// NETGSM_SANTRAL_TRUNK (8xxxxxxxxx biçiminde santral numarası).

export class CallError extends Error {
  constructor(public code: "call_unavailable" | "phone_missing" | "call_failed" | "service_unavailable") { super(code); }
}

export function callsConfigured() {
  return Boolean(process.env.NETGSM_SANTRAL_USERNAME && process.env.NETGSM_SANTRAL_PASSWORD && process.env.NETGSM_SANTRAL_TRUNK);
}

/** Türkiye cep numarasını Netgsm'in beklediği 5xxxxxxxxx biçimine getirir; geçersizse null. */
export function netgsmPhone(value: unknown) {
  if (typeof value !== "string") return null;
  const digits = value.replace(/\D/g, "").replace(/^(90|0)/, "");
  return /^5\d{9}$/.test(digits) ? digits : null;
}

export async function bridgeOrderCall(requestId: string, orderId: string, side: "customer" | "provider") {
  const db = createSupabaseServiceRoleClient();
  if (!db) throw new CallError("service_unavailable");
  const mark = (status: "connecting" | "failed" | "unavailable", ref?: string) =>
    db.from("order_call_requests").update({ status, provider_ref: ref ?? null }).eq("id", requestId);
  if (!callsConfigured()) { await mark("unavailable"); throw new CallError("call_unavailable"); }

  const { data: order } = await db.from("commerce_orders").select("customer_id,provider_id").eq("id", orderId).maybeSingle();
  if (!order) { await mark("failed"); throw new CallError("call_failed"); }
  const [{ data: profile }, { data: provider }, { data: crew }] = await Promise.all([
    db.from("profiles").select("phone").eq("id", order.customer_id).maybeSingle(),
    db.from("providers").select("phone").eq("id", order.provider_id).maybeSingle(),
    db.from("order_crew_assignments" as never).select("member_id").eq("order_id" as never, orderId as never).maybeSingle(),
  ]);
  // İş bir ekip üyesine atanmışsa usta tarafı o üyenin doğrulanmış numarasıdır; yoksa profildeki usta numarası.
  let crewPhone: string | null = null;
  const memberId = (crew as { member_id: string } | null)?.member_id;
  if (memberId) {
    const { data: member } = await db.from("provider_team_members" as never).select("user_id").eq("id" as never, memberId as never).eq("status" as never, "active" as never).maybeSingle();
    const userId = (member as { user_id: string | null } | null)?.user_id;
    if (userId) crewPhone = (await db.from("profiles").select("phone").eq("id", userId).maybeSingle()).data?.phone ?? null;
  }
  const customer = netgsmPhone(profile?.phone), usta = netgsmPhone(crewPhone) ?? netgsmPhone(provider?.phone);
  if (!customer || !usta) { await mark("failed"); throw new CallError("phone_missing"); }

  const username = process.env.NETGSM_SANTRAL_USERNAME!;
  const query = new URLSearchParams({
    username,
    password: process.env.NETGSM_SANTRAL_PASSWORD!,
    caller: side === "customer" ? customer : usta,
    called: side === "customer" ? usta : customer,
    ring_timeout: "30",
    crm_id: requestId,
    wait_response: "0",
    originate_order: "if",
    trunk: process.env.NETGSM_SANTRAL_TRUNK!,
    call_time: "900",
  });
  try {
    const response = await fetch(`https://crmsntrl.netgsm.com.tr/${encodeURIComponent(username)}/linkup?${query}`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
    const body = (await response.json().catch(() => null)) as { status?: string; code?: string; unique_id?: string } | null;
    if (!response.ok || !body || String(body.status).toLowerCase() !== "success") {
      logWarn("Order call bridge refused.", { requestId, httpStatus: response.status, code: body?.code ?? null });
      await mark("failed");
      throw new CallError("call_failed");
    }
    await mark("connecting", body.unique_id?.slice(0, 120));
  } catch (error) {
    if (error instanceof CallError) throw error;
    logWarn("Order call bridge unreachable.", { requestId });
    await mark("failed");
    throw new CallError("call_failed");
  }
}
