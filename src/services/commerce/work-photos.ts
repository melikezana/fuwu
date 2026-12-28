import { randomUUID } from "node:crypto";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { logWarn } from "@/lib/logger";
import { parseExtraPhoto, type ParsedPhoto } from "@/services/ai/extra-review";

/**
 * İş fotoğrafları: usta işe başlarken en fazla 2, bitirirken en fazla 2 fotoğraf çeker ve tek cümle not yazar;
 * müşteri bitişte fotoğrafları görüp hizmeti onaylar. Anlaşmazlıkta iki tarafı da korur.
 *
 * KVKK: ev içi fotoğraf kişisel veri içerebilir. Bu yüzden
 *  - müşteri ÖNCEDEN bilgilendirilir ve açık izin verir; izin yoksa usta yükleyemez,
 *  - izin geri alınırsa fotoğraflar hemen silinir,
 *  - fotoğraf sunucuda yeniden kodlanır: EXIF (konum, cihaz, saat) atılır, uzun kenar 1600 px'e indirilir,
 *  - özel kovada tutulur, taraflara 10 dakikalık imzalı bağlantı verilir, 30 gün sonra silinir (cron),
 *  - tablolar istemciye kapalıdır; yalnızca bu dosya (service role) yazar/okur, API tarafın kimliğini doğrular.
 */

export const WORK_PHOTO_BUCKET = "order-work-photos";
export const MAX_PHOTOS_PER_PHASE = 2;
export const WORK_NOTE_MIN = 3;
export const WORK_NOTE_MAX = 140;
export const WORK_PHOTO_RETENTION_DAYS = 30;
export const WORK_PHOTO_MAX_EDGE = 1600;
const SIGNED_URL_SECONDS = 600;

export type WorkPhase = "start" | "finish";
export type WorkPhoto = { id: string; phase: WorkPhase; url: string | null; created_at: string; mine: boolean };
export type WorkLog = {
  consent: { given: boolean; at: string | null; revoked: boolean };
  note: { text: string | null; at: string | null };
  photos: WorkPhoto[];
  limits: { perPhase: number; noteMax: number; retentionDays: number };
};

export type WorkPhotoError = "consent_required" | "phase_full" | "image_invalid" | "image_processing_failed" | "storage_unavailable" | "note_invalid" | "photo_not_found";
export class WorkPhotoFailure extends Error {
  constructor(public readonly code: WorkPhotoError) { super(code); }
}

export const isWorkPhase = (value: unknown): value is WorkPhase => value === "start" || value === "finish";

/** Tek cümle iş notu: 3–140 karakter, satır sonu yok, fazla boşluk tek boşluğa iner. */
export function normalizeWorkNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < WORK_NOTE_MIN || text.length > WORK_NOTE_MAX) return null;
  return text;
}

/** Kişisel veri sızdırmamak için fotoğraf yeniden kodlanır: EXIF/GPS atılır, boyut sınırlanır. Her zaman JPEG döner. */
export async function sanitizeWorkPhoto(photo: ParsedPhoto): Promise<{ buffer: Buffer; mime: "image/jpeg" }> {
  try {
    const sharp = (await import("sharp")).default;
    const buffer = await sharp(photo.buffer, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate() // EXIF yönünü piksele işler, sonra EXIF atılır
      .resize({ width: WORK_PHOTO_MAX_EDGE, height: WORK_PHOTO_MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer(); // withMetadata çağrılmadığı için EXIF, ICC ve GPS yazılmaz
    return { buffer, mime: "image/jpeg" };
  } catch (error) {
    logWarn("Work photo sanitize failed.", { message: error instanceof Error ? error.message : String(error) });
    throw new WorkPhotoFailure("image_processing_failed");
  }
}

export const parseWorkPhoto = parseExtraPhoto;

type Db = NonNullable<ReturnType<typeof createSupabaseServiceRoleClient>>;
function db(): Db {
  const client = createSupabaseServiceRoleClient();
  if (!client) throw new WorkPhotoFailure("storage_unavailable");
  return client;
}

export async function loadWorkLog(orderId: string, viewerId: string): Promise<WorkLog> {
  const client = createSupabaseServiceRoleClient();
  const empty: WorkLog = { consent: { given: false, at: null, revoked: false }, note: { text: null, at: null }, photos: [], limits: { perPhase: MAX_PHOTOS_PER_PHASE, noteMax: WORK_NOTE_MAX, retentionDays: WORK_PHOTO_RETENTION_DAYS } };
  if (!client) return empty;
  const [{ data: log }, { data: rows }] = await Promise.all([
    client.from("order_work_log").select("photo_consent_at,photo_consent_revoked_at,note,note_at").eq("order_id", orderId).maybeSingle(),
    client.from("order_work_photos").select("id,phase,storage_path,uploaded_by,created_at").eq("order_id", orderId).gt("expires_at", new Date().toISOString()).order("created_at"),
  ]);
  const photos = rows ?? [];
  const urls = await signPaths(client, photos.map(p => p.storage_path));
  const given = Boolean(log?.photo_consent_at) && !log?.photo_consent_revoked_at;
  return {
    ...empty,
    consent: { given, at: log?.photo_consent_at ?? null, revoked: Boolean(log?.photo_consent_revoked_at) },
    note: { text: log?.note ?? null, at: log?.note_at ?? null },
    photos: photos.map(p => ({ id: p.id, phase: p.phase, url: urls[p.storage_path] ?? null, created_at: p.created_at, mine: p.uploaded_by === viewerId })),
  };
}

async function signPaths(client: Db, paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await client.storage.from(WORK_PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl && !item.error) out[item.path] = item.signedUrl;
  return out;
}

export async function hasConsent(orderId: string): Promise<boolean> {
  const { data } = await db().from("order_work_log").select("photo_consent_at,photo_consent_revoked_at").eq("order_id", orderId).maybeSingle();
  return Boolean(data?.photo_consent_at) && !data?.photo_consent_revoked_at;
}

/** Müşteri fotoğraf iznini verir (aydınlatma metnini gördükten sonra). */
export async function giveConsent(orderId: string, customerId: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await db().from("order_work_log").upsert({ order_id: orderId, photo_consent_at: now, photo_consent_by: customerId, photo_consent_revoked_at: null, updated_at: now }, { onConflict: "order_id" });
  if (error) { logWarn("Work photo consent save failed.", { message: error.message }); throw new WorkPhotoFailure("storage_unavailable"); }
  await audit(customerId, orderId, "work.photo.consent_given");
}

/** Müşteri izni geri alır: fotoğraflar hemen silinir (KVKK m.7 — amaç ortadan kalkınca imha). */
export async function revokeConsent(orderId: string, customerId: string): Promise<{ deleted: number }> {
  const client = db();
  const now = new Date().toISOString();
  const { error } = await client.from("order_work_log").upsert({ order_id: orderId, photo_consent_revoked_at: now, updated_at: now }, { onConflict: "order_id" });
  if (error) throw new WorkPhotoFailure("storage_unavailable");
  const deleted = await deleteOrderPhotos(client, orderId);
  await audit(customerId, orderId, "work.photo.consent_revoked", { deleted });
  return { deleted };
}

export async function addWorkPhoto(orderId: string, phase: WorkPhase, uploaderId: string, photo: ParsedPhoto): Promise<WorkPhoto> {
  const client = db();
  if (!(await hasConsent(orderId))) throw new WorkPhotoFailure("consent_required");
  const { count } = await client.from("order_work_photos").select("id", { count: "exact", head: true }).eq("order_id", orderId).eq("phase", phase);
  if ((count ?? 0) >= MAX_PHOTOS_PER_PHASE) throw new WorkPhotoFailure("phase_full");
  const clean = await sanitizeWorkPhoto(photo);
  const path = `${orderId}/${phase}-${randomUUID().slice(0, 8)}.jpg`;
  const { error: uploadError } = await client.storage.from(WORK_PHOTO_BUCKET).upload(path, clean.buffer, { contentType: clean.mime, upsert: false });
  if (uploadError) { logWarn("Work photo upload failed.", { message: uploadError.message }); throw new WorkPhotoFailure("storage_unavailable"); }
  const { data, error } = await client.from("order_work_photos").insert({ order_id: orderId, phase, storage_path: path, uploaded_by: uploaderId }).select("id,created_at").single();
  if (error || !data) { await client.storage.from(WORK_PHOTO_BUCKET).remove([path]); throw new WorkPhotoFailure("storage_unavailable"); }
  await audit(uploaderId, orderId, "work.photo.added", { phase });
  const urls = await signPaths(client, [path]);
  return { id: data.id, phase, url: urls[path] ?? null, created_at: data.created_at, mine: true };
}

/** Yükleyen kişi kendi fotoğrafını kaldırabilir (yanlış kare). */
export async function removeWorkPhoto(orderId: string, photoId: string, uploaderId: string): Promise<void> {
  const client = db();
  const { data } = await client.from("order_work_photos").select("id,storage_path").eq("id", photoId).eq("order_id", orderId).eq("uploaded_by", uploaderId).maybeSingle();
  if (!data) throw new WorkPhotoFailure("photo_not_found");
  await client.storage.from(WORK_PHOTO_BUCKET).remove([data.storage_path]);
  await client.from("order_work_photos").delete().eq("id", data.id);
  await audit(uploaderId, orderId, "work.photo.removed");
}

export async function saveWorkNote(orderId: string, authorId: string, value: unknown): Promise<string> {
  const note = normalizeWorkNote(value);
  if (!note) throw new WorkPhotoFailure("note_invalid");
  const now = new Date().toISOString();
  const { error } = await db().from("order_work_log").upsert({ order_id: orderId, note, note_by: authorId, note_at: now, updated_at: now }, { onConflict: "order_id" });
  if (error) throw new WorkPhotoFailure("storage_unavailable");
  return note;
}

async function deleteOrderPhotos(client: Db, orderId: string): Promise<number> {
  const { data } = await client.from("order_work_photos").select("id,storage_path").eq("order_id", orderId);
  const rows = data ?? [];
  if (!rows.length) return 0;
  await client.storage.from(WORK_PHOTO_BUCKET).remove(rows.map(r => r.storage_path));
  await client.from("order_work_photos").delete().in("id", rows.map(r => r.id));
  return rows.length;
}

/** Saklama süresi dolan fotoğrafları siler (cron). Depodaki dosya ve satır birlikte gider. */
export async function purgeExpiredWorkPhotos(limit = 200): Promise<{ deleted: number }> {
  const client = createSupabaseServiceRoleClient();
  if (!client) return { deleted: 0 };
  const { data } = await client.from("order_work_photos").select("id,storage_path").lte("expires_at", new Date().toISOString()).limit(limit);
  const rows = data ?? [];
  if (!rows.length) return { deleted: 0 };
  const { error } = await client.storage.from(WORK_PHOTO_BUCKET).remove(rows.map(r => r.storage_path));
  if (error) { logWarn("Work photo purge: storage remove failed.", { message: error.message }); return { deleted: 0 }; }
  await client.from("order_work_photos").delete().in("id", rows.map(r => r.id));
  return { deleted: rows.length };
}

async function audit(actorId: string, orderId: string, action: string, metadata: Record<string, string | number> = {}) {
  // Yalnızca olay ve sayılar; fotoğraf yolu, içerik ya da not denetim kaydına yazılmaz.
  const { error } = await db().from("audit_logs").insert({ actor_user_id: actorId, entity_type: "order", entity_id: orderId, action, metadata });
  if (error) logWarn("Work photo audit insert failed.", { message: error.message });
}
