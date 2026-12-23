import { trackProductEvent } from "@/services/analytics/product-events";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { arrivalStage, notifyArrival, notifyExtraProposed, notifyOrderStatus, notifyProvider, notifyRescue, providerEventForStatus, type ArrivalPresence } from "@/services/notifications/push";
import { checkRateLimitWithRedis } from "@/lib/security/rateLimitRedis";
import { notifyProviderOfCancellation } from "@/services/commerce/provider-order-sms";
import { notifyAdminOfTrustCase } from "@/services/notifications/partner-sms";
import { commerceDatabaseError, withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { getRequestOrigin } from "@/lib/security/safeRedirect";
import { NextRequest, NextResponse } from "next/server";
import { getServerAuthContext } from "@/services/auth/server";
import { isUuid } from "@/lib/utils/validation";
import { processOrderSettlement } from "@/services/commerce/settlement";
import { submitProviderReview } from "@/services/reviews";
import { getPublicErrorMessage } from "@/lib/errors";
import { revalidatePath } from "next/cache";
import { logWarn } from "@/lib/logger";
import { ruleVerdict } from "@/lib/ai/extra-review";
import { parseExtraPhoto, runExtraReview, signExtraPhotos, storeExtraPhoto } from "@/services/ai/extra-review";
async function handleGET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isUuid(id)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const { data: owned, error } = await db.from("commerce_orders").select("provider_id,customer_id,status,payment_method,offering_id").eq("id", id).maybeSingle();
  let order: { provider_id: string; customer_id: string | null; status?: string; payment_method?: string | null; offering_id?: string | null } | null = owned;
  if (!error && !order) {
    // İşe atanmış ekip üyesi: siparişi RLS ile okuyamaz; yalnızca saha bilgileri (konum durumu, varış noktası) döner.
    const { data: crewView } = await db.rpc("crew_order_view" as never, { p_order_id: id } as never);
    const providerId = (crewView as { order?: { provider_id?: string } } | null)?.order?.provider_id;
    if (providerId) order = { provider_id: providerId, customer_id: null };
  }
  if (error || !order) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const isCustomer = order.customer_id === user.id;
  const [{ data: changes, error: changesError }, { data: provider }, presence, providerPosition, customerRating, destination, crew] = await Promise.all([
    db.from("order_scope_changes").select("id,scope,extra_minor,status,created_at,title,quantity,unit_price_minor,addon_id,photo_path,ai_review,flagged").eq("order_id", id).order("created_at"),
    db.from("providers").select("name,profile_image_url").eq("id", order.provider_id).maybeSingle(),
    // İki taraflı konum durumu: yalnızca mesafe ve yakınlık; karşı tarafın koordinatı dönmez.
    db.rpc("trust_presence", { p_order_id: id }).then(r => (r.error ? null : r.data), () => null),
    // Usta yoldayken yalnızca müşteriye: ustanın haritadaki konumu (Martı kalıbı).
    isCustomer ? db.rpc("trust_provider_position", { p_order_id: id }).then(r => (r.error ? null : r.data), () => null) : Promise.resolve(null),
    // Yalnızca ustaya: müşterinin toplam puanı ve bu siparişi puanlayıp puanlamadığı.
    isCustomer ? Promise.resolve(null) : db.rpc("trust_customer_rating", { p_order_id: id }).then(r => (r.error ? null : r.data), () => null),
    // Varış noktası (müşteri adresi konumdan seçtiyse): müşteriye ve aktif siparişte ustaya; harita ve yol tarifi için.
    db.rpc("commerce_order_destination" as never, { p_order_id: id } as never).then(r => (r.error ? null : r.data), () => null),
    // Bu işe kim geliyor? (ekip üyesi atandıysa adı ve Face ID hazır mı)
    db.rpc("commerce_order_crew" as never, { p_order_id: id } as never).then(r => (r.error ? null : r.data), () => null),
  ]);
  // Şirket kurulana kadar ödeme iş bitince ustaya: nakit ya da IBAN. IBAN yalnızca bu siparişin müşterisine ve iş
  // başladıktan sonra gösterilir (randevu öncesi ödeme istenemez).
  const transfer = isCustomer && order.payment_method === "PAY_AT_DOOR" && order.status === "IN_PROGRESS" ? await providerTransfer(order.provider_id) : null;
  // İş sırasında ek iş (Martı TAG'deki "ek durak" gibi): onaylanan ek işler kapıda ödenecek toplama eklenir.
  const extrasMinor = (changes ?? []).filter(change => change.status === "accepted").reduce((sum, change) => sum + (Number(change.extra_minor) || 0), 0);
  // Ek iş fotoğrafları özel kovada; taraflara 10 dakikalık imzalı bağlantı verilir (RLS zaten yalnızca tarafların satırları okumasına izin verir).
  const photoUrls = await signExtrasPhotos(changes);
  // Ustaya, iş sürerken bu hizmetin hazır ekstraları (fiyatı katalogda); serbest kalemde fiyatı kendisi girer.
  const extraOptions = !isCustomer && order.status === "IN_PROGRESS" && order.offering_id ? await serviceExtras(db, order.offering_id) : [];
  return NextResponse.json(changesError ? { error: commerceDatabaseError(changesError) } : { changes: (changes || []).map(change => withPhotoUrl(change, photoUrls)), extrasMinor, extraOptions, provider, presence, providerPosition, customerRating, destination, crew, transfer }, { status: changesError ? 503 : 200 });
}

type ChangeRow = { photo_path?: string | null } & Record<string, unknown>;
async function signExtrasPhotos(changes: ChangeRow[] | null) {
  try { return await signExtraPhotos((changes ?? []).map(change => change.photo_path)); } catch { return {}; }
}
function withPhotoUrl(change: ChangeRow, urls: Record<string, string>) {
  const { photo_path, ...rest } = change;
  return { ...rest, photoUrl: photo_path ? urls[photo_path] ?? null : null };
}

async function serviceExtras(db: NonNullable<Awaited<ReturnType<typeof getServerAuthContext>>["supabase"]>, offeringId: string) {
  const { data: offering } = await db.from("provider_service_offerings").select("service_id").eq("id", offeringId).maybeSingle();
  if (!offering?.service_id) return [];
  const { data } = await db.from("service_addons").select("id,name,description,price_minor,max_quantity").eq("service_id", offering.service_id).eq("is_active", true).order("sort_order").limit(30);
  return data ?? [];
}

async function providerTransfer(providerId: string) {
  const service = createSupabaseServiceRoleClient();
  if (!service) return null;
  const { data } = await service.from("providers").select("payout_iban,legal_name,name").eq("id", providerId).maybeSingle();
  const iban = (data?.payout_iban ?? "").replace(/\s+/g, "").toUpperCase();
  if (!/^TR\d{24}$/.test(iban)) return null;
  return { iban, holder: (data?.legal_name || data?.name || "").slice(0, 120) };
}
export const GET = withCommerceApi(handleGET);
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== getRequestOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "commerce.order.action", 30, 60_000, user.id);
  if (limited) return limited;
  const { id } = await params;
  const b = await request.json().catch(() => null);
  if (!isUuid(id) || !b) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  if (b.action === "location") {
    if (![b.lat, b.lng, b.accuracy].every(value => typeof value === "number" && Number.isFinite(value))) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    // Ölçüm zamanı (cihazın GPS zamanı) sunucu kayıt zamanından ayrı gider; sunucu 90 sn üstü eski ölçümü reddeder (güven denetimi L-01).
    const measuredAt = typeof b.measuredAt === "number" && Number.isFinite(b.measuredAt) && b.measuredAt > 0 ? new Date(b.measuredAt).toISOString() : null;
    const { data, error } = await db.rpc("trust_share_location", { p_order_id: id, p_lat: b.lat, p_lng: b.lng, p_accuracy: b.accuracy, p_measured_at: measuredAt });
    const failure = data && typeof data === "object" && !Array.isArray(data) && "error" in data ? String(data.error) : null;
    // Usta yaklaşınca ve kapıya gelince müşteriye bildirim: aşama başına bir kez (12 saatlik tekil sayaç).
    const stage = !error && !failure ? arrivalStage(data as ArrivalPresence) : null;
    if (stage) {
      const once = await checkRateLimitWithRedis({ action: `push:${stage.stage}:${id}`, limit: 1, windowMs: 12 * 3_600_000, supabase: db, userId: user.id }).catch(() => ({ allowed: false }));
      if (once.allowed) notifyArrival(id, stage, user.id);
    }
    return NextResponse.json(error || failure ? { error: error ? commerceDatabaseError(error) : failure } : { presence: data }, { status: error || failure ? 409 : 200 });
  }
  if (b.action === "destination") {
    if (![b.lat, b.lng].every(value => typeof value === "number" && Number.isFinite(value))) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    const { data, error } = await db.rpc("commerce_set_order_destination" as never, { p_order_id: id, p_lat: b.lat, p_lng: b.lng } as never);
    const failure = data && typeof data === "object" && !Array.isArray(data) && "error" in data ? String((data as { error: unknown }).error) : null;
    return NextResponse.json(error || failure ? { error: error ? commerceDatabaseError(error) : failure } : { ok: true }, { status: error || failure ? 409 : 200 });
  }
  if (b.action === "rate_customer") {
    const tags = Array.isArray(b.tags) ? b.tags.filter((t: unknown): t is string => typeof t === "string").slice(0, 5) : [];
    if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5 || (b.comment != null && (typeof b.comment !== "string" || b.comment.length > 500))) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    const { data, error } = await db.rpc("trust_rate_customer", { p_order_id: id, p_rating: b.rating, p_tags: tags, p_comment: b.comment ?? null });
    const failure = data && typeof data === "object" && !Array.isArray(data) && "error" in data ? String(data.error) : null;
    return NextResponse.json(error || failure ? { error: error ? commerceDatabaseError(error) : failure } : { ok: true }, { status: error || failure ? 409 : 200 });
  }
  if (b.action === "service_code" || b.action === "attest_arrival") {
    // attest_arrival: konum yan yana göstermese de müşteri "Usta yanımda" der ve kodu açar (Face ID yine zorunlu).
    const { data, error } = b.action === "attest_arrival"
      ? await db.rpc("trust_attest_arrival" as never, { p_order_id: id } as never)
      : await db.rpc("trust_issue_service_code", { p_order_id: id });
    const failure = data && typeof data === "object" && !Array.isArray(data) && "error" in data ? String((data as { error: unknown }).error) : null;
    if (!error && !failure) notifyProvider(id, "code_ready", user.id);
    return NextResponse.json(error || failure ? { error: error ? commerceDatabaseError(error) : failure } : data, { status: error || failure ? 409 : 200 });
  }
  if (b.action === "scope_change") {
    if (b.changeId ? (!isUuid(b.changeId) || typeof b.accept !== "boolean") : (typeof b.scope !== "string" || b.scope.length < 10 || b.scope.length > 2000 || !Number.isSafeInteger(b.extraMinor) || b.extraMinor < 0)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    const { error } = await db.rpc("trust_scope_change", { p_order_id: id, ...(b.changeId ? { p_change_id: b.changeId, p_accept: b.accept } : { p_scope: b.scope, p_extra_minor: b.extraMinor }) });
    if (!error) {
      if (b.changeId) notifyProvider(id, b.accept ? "extra_accepted" : "extra_declined", user.id);
      else notifyExtraProposed(id, user.id);
      if (b.changeId) { if (b.accept) trackProductEvent({ event: "price_change_approved", role: "customer", userId: user.id, orderId: id, source: "scope_change" }); }
      else trackProductEvent({ event: "price_change_requested", role: "provider", userId: user.id, orderId: id, source: "scope_change" });
    }
    return NextResponse.json(error ? { error: commerceDatabaseError(error) } : { ok: true }, { status: error ? 409 : 200 });
  }
  if (b.action === "extra") {
    // Usta ek iş önerir: katalog ekstrası (fiyat sunucuda) ya da serbest kalem (ad + birim fiyat). Müşteri onaylamadan eklenmez.
    const addonId = b.addonId == null ? null : b.addonId;
    const quantity = b.quantity == null ? 1 : b.quantity;
    const title = typeof b.title === "string" ? b.title.trim() : "";
    const note = typeof b.note === "string" ? b.note.trim() : "";
    const valid = (addonId === null || isUuid(addonId)) && Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 20 && note.length <= 200
      && (addonId !== null || (title.length >= 3 && title.length <= 80 && Number.isSafeInteger(b.unitPriceMinor) && b.unitPriceMinor >= 100 && b.unitPriceMinor <= 5_000_000));
    if (!valid) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    // Fuwi ek iş kontrolü, 1. katman: ev hizmeti dışı kalem (araç, yazılım, sağlık…) hiç kaydedilmez.
    const photo = parseExtraPhoto(b.photo);
    if (photo === "invalid") return NextResponse.json({ error: "image_invalid" }, { status: 400 });
    const unitPriceMinor = addonId ? 0 : Number(b.unitPriceMinor);
    if (!addonId && ruleVerdict({ title, note, unitPriceMinor, quantity, fromCatalog: false, orderTotalMinor: 0 }) === "out_of_scope") return NextResponse.json({ error: "extra_out_of_scope" }, { status: 400 });
    const { data, error } = await db.rpc("commerce_propose_extra" as never, { p_order_id: id, p_addon_id: addonId, p_quantity: quantity, p_title: addonId ? null : title, p_unit_price_minor: addonId ? null : b.unitPriceMinor, p_note: note || null } as never);
    if (error) return NextResponse.json({ error: commerceDatabaseError(error) }, { status: 409 });
    const changeId = String(data);
    notifyExtraProposed(id, user.id); trackProductEvent({ event: "price_change_requested", role: "provider", userId: user.id, orderId: id, source: addonId ? "catalog" : "custom" });
    // 2. katman (en iyi çaba): fotoğraf saklanır, Fuwi fiyat/kapsam kontrolü yapar (model yoksa kurallar). Sonuç müşteriye
    // uyarı olarak gider; karar müşterinin. Kontrol başarısız olursa ek iş yine kaydedilmiştir; yanıt review=null döner.
    let review = null;
    try {
      const [{ data: orderRow }, { data: changeRow }] = await Promise.all([
        db.from("commerce_orders").select("total_minor,service_name,scope").eq("id", id).maybeSingle(),
        db.from("order_scope_changes").select("title,unit_price_minor,quantity").eq("id", changeId).maybeSingle(),
      ]);
      const photoPath = photo ? await storeExtraPhoto(id, changeId, photo) : null;
      review = await runExtraReview(id, changeId, {
        title: String(changeRow?.title ?? title), note, quantity: Number(changeRow?.quantity ?? quantity), unitPriceMinor: Number(changeRow?.unit_price_minor ?? unitPriceMinor),
        fromCatalog: Boolean(addonId), orderTotalMinor: Number(orderRow?.total_minor ?? 0), serviceName: String(orderRow?.service_name ?? ""), scope: orderRow?.scope ?? null, imageDataUrl: photo?.dataUrl ?? null,
      }, photoPath);
    } catch (reviewError) {
      logWarn("Extra review skipped.", { message: reviewError instanceof Error ? reviewError.message : "unknown" });
    }
    return NextResponse.json({ ok: true, changeId, review });
  }
  if (b.action === "report") {
    if (typeof b.reason !== "string" || b.reason.trim().length < 10 || b.reason.length > 2000 || !["safety", "complaint", "appeal", "no_show", "unreachable"].includes(b.kind)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    const { data: caseId, error } = await db.rpc("trust_report_case", { p_order_id: id, p_kind: b.kind, p_reason: b.reason.trim() });
    if (!error) { notifyAdminOfTrustCase(b.kind); trackProductEvent({ event: "support_requested", role: b.kind === "appeal" ? "provider" : "customer", userId: user.id, orderId: id, source: b.kind }); }
    // Vaka numarası: müşteri destekle yazışırken kayda atıf yapabilsin (araştırma: "görüştük deyip çözmüyor" şikâyeti).
    return NextResponse.json(error ? { error: commerceDatabaseError(error) } : { ok: true, caseNo: typeof caseId === "string" ? caseId.slice(0, 8).toUpperCase() : null }, { status: error ? 409 : 200 });
  }
  if (b.action === "review") {
    if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5 || typeof b.comment !== "string" || b.comment.length > 1000) return NextResponse.json({ error: "invalid_review" }, { status: 400 });
    const { data: order } = await db.from("commerce_orders").select("provider_id").eq("id", id).eq("customer_id", user.id).maybeSingle();
    if (!order) return NextResponse.json({ error: "review_not_eligible" }, { status: 403 });
    try {
      await submitProviderReview({ providerId: order.provider_id, orderId: id, rating: b.rating, comment: b.comment }, db);
      revalidatePath(`/providers/${order.provider_id}`);
      revalidatePath(`/orders/${id}`);
      revalidatePath("/account");
      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json({ error: "review_not_eligible", message: getPublicErrorMessage(error, "Değerlendirme gönderilemedi.") }, { status: 409 });
    }
  }
  const result = typeof b.status === "string" && (b.code == null || (typeof b.code === "string" && /^\d{6}$/.test(b.code)))
      ? await db.rpc("commerce_transition_order", { p_order_id: id, p_status: b.status, p_code: b.code })
      : { data: null, error: { message: "invalid_selection" } };
  const rpcError = result.data && typeof result.data === "object" && "error" in result.data ? String(result.data.error) : null;
  if (!result.error && !rpcError && result.data && typeof result.data === "object" && "status" in result.data) {
    if (result.data.status === "COMPLETED") await processOrderSettlement(id, "release");
    if (result.data.status === "REFUND_PENDING") await processOrderSettlement(id, "refund");
    // Müşteriye anlık bildirim (isteği bekletmez; müşterinin kendi işlemi için gönderilmez).
    const awaitingCustomer = "awaiting_customer" in result.data && result.data.awaiting_customer === true;
    const status = String(result.data.status);
    const cancelling = status === "CANCELLED" || status === "REFUND_PENDING";
    // İptali kim yaptı: usta iptal ettiyse müşteriye Rescue (başka usta bul) bildirimi gider; genel iptal bildirimi gönderilmez.
    const byProvider = cancelling && "cancelled_by" in result.data && result.data.cancelled_by === "provider";
    if (byProvider) notifyRescue(id); else notifyOrderStatus(id, status, user.id, { awaitingCustomer });
    // Müşterinin işlemi (iptal, sorun, onay) ustaya da haber verilir; yakın randevu iptali SMS ile de gider.
    const providerEvent = awaitingCustomer || byProvider ? null : providerEventForStatus(status);
    if (providerEvent) notifyProvider(id, providerEvent, user.id);
    if (providerEvent === "cancelled") notifyProviderOfCancellation(id);
    if (cancelling) trackProductEvent({ event: "booking_cancelled", role: byProvider ? "provider" : "customer", userId: user.id, orderId: id, source: byProvider ? "provider" : "customer" });
    else if (status === "COMPLETED") trackProductEvent({ event: "service_completed", role: "customer", userId: user.id, orderId: id });
  }
  return NextResponse.json(result.error || rpcError ? { error: result.error ? commerceDatabaseError(result.error) : rpcError } : { ok: true }, { status: result.error || rpcError ? 409 : 200 });
}

export const POST = withCommerceApi(handlePOST);
