import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { getRequestOrigin } from "@/lib/security/safeRedirect";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { isUuid } from "@/lib/utils/validation";
import { getServerAuthContext } from "@/services/auth/server";
import { notifyWorkPhotoConsent } from "@/services/notifications/push";
import {
  addWorkPhoto, giveConsent, isWorkPhase, loadWorkLog, parseWorkPhoto, removeWorkPhoto, revokeConsent, saveWorkNote, WorkPhotoFailure,
} from "@/services/commerce/work-photos";

/**
 * İş fotoğrafları ve tek cümle not.
 *  GET  → izin durumu, not, imzalı fotoğraf bağlantıları (yalnızca siparişin taraflarına)
 *  POST → consent / revoke (müşteri), photo / remove_photo / note (usta ya da atanmış ekip üyesi)
 * Tablolar istemciye kapalıdır; yetki burada çözülür, veri service role ile yazılır.
 */
type Context = { params: Promise<{ id: string }> };
type Party = { role: "customer" | "provider" | "crew"; status: string; serviceCompleted: boolean };
const ACTIVE = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];

async function resolveParty(id: string, userId: string, db: NonNullable<Awaited<ReturnType<typeof getServerAuthContext>>["supabase"]>): Promise<Party | null> {
  const { data: owned } = await db.from("commerce_orders").select("customer_id,status,service_completed_at").eq("id", id).maybeSingle();
  if (owned) return { role: owned.customer_id === userId ? "customer" : "provider", status: owned.status, serviceCompleted: Boolean(owned.service_completed_at) };
  // Atanmış ekip üyesi siparişi RLS ile göremez; crew_order_view yalnızca ekipteyse döner.
  const { data: crewView } = await db.rpc("crew_order_view" as never, { p_order_id: id } as never);
  const order = (crewView as { order?: { status?: string; service_completed_at?: string | null } } | null)?.order;
  if (!order?.status) return null;
  return { role: "crew", status: order.status, serviceCompleted: Boolean(order.service_completed_at) };
}

const statusOf = (code: WorkPhotoFailure["code"]) =>
  code === "storage_unavailable" ? 503 : code === "phase_full" || code === "consent_required" ? 409 : code === "photo_not_found" ? 404 : code === "image_processing_failed" ? 422 : 400;
const fail = (error: unknown) => error instanceof WorkPhotoFailure
  ? NextResponse.json({ error: error.code }, { status: statusOf(error.code) })
  : NextResponse.json({ error: "service_unavailable" }, { status: 503 });

async function handleGET(_request: NextRequest, { params }: Context) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const party = await resolveParty(id, user.id, db);
  if (!party) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  try { return NextResponse.json({ role: party.role, ...(await loadWorkLog(id, user.id)) }); } catch (error) { return fail(error); }
}

async function handlePOST(request: NextRequest, { params }: Context) {
  const origin = request.headers.get("origin");
  if (origin && origin !== getRequestOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const { user, supabase: db } = await getServerAuthContext();
  if (!user || !db) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "commerce.order.photos", 20, 60_000, user.id);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  const party = await resolveParty(id, user.id, db);
  if (!party) return NextResponse.json({ error: "order_not_found" }, { status: 404 });
  const worker = party.role === "provider" || party.role === "crew";
  try {
    switch (body.action) {
      case "consent": {
        if (party.role !== "customer" || !ACTIVE.includes(party.status)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
        await giveConsent(id, user.id);
        notifyWorkPhotoConsent(id, user.id);
        return NextResponse.json({ ok: true, ...(await loadWorkLog(id, user.id)) });
      }
      case "revoke": {
        if (party.role !== "customer") return NextResponse.json({ error: "forbidden" }, { status: 403 });
        const { deleted } = await revokeConsent(id, user.id);
        return NextResponse.json({ ok: true, deleted, ...(await loadWorkLog(id, user.id)) });
      }
      case "photo": {
        if (!worker || party.status !== "IN_PROGRESS") return NextResponse.json({ error: "forbidden" }, { status: 403 });
        if (!isWorkPhase(body.phase)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
        // Başlangıç fotoğrafı usta "bitti" dedikten sonra eklenemez; bitiş fotoğrafı iş sürerken ve onay beklerken eklenebilir.
        if (body.phase === "start" && party.serviceCompleted) return NextResponse.json({ error: "phase_closed" }, { status: 409 });
        const photo = parseWorkPhoto(body.photo);
        if (!photo || photo === "invalid") return NextResponse.json({ error: "image_invalid" }, { status: 400 });
        return NextResponse.json({ ok: true, photo: await addWorkPhoto(id, body.phase, user.id, photo) });
      }
      case "remove_photo": {
        if (!worker || party.status !== "IN_PROGRESS") return NextResponse.json({ error: "forbidden" }, { status: 403 });
        if (typeof body.photoId !== "string" || !isUuid(body.photoId)) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
        await removeWorkPhoto(id, body.photoId, user.id);
        return NextResponse.json({ ok: true });
      }
      case "note": {
        if (!worker || party.status !== "IN_PROGRESS") return NextResponse.json({ error: "forbidden" }, { status: 403 });
        return NextResponse.json({ ok: true, note: await saveWorkNote(id, user.id, body.text) });
      }
      default:
        return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
    }
  } catch (error) { return fail(error); }
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
