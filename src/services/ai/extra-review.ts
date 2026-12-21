import { randomUUID } from "node:crypto";
import { hasAiProvider, requestStructuredJson } from "@/lib/ai/model-gateway";
import { reviewExtra, reviewFromRules, type ExtraReview, type ExtraReviewInput } from "@/lib/ai/extra-review";
import { detectImageMagicByteMimeType } from "@/lib/validations/imageMagicBytes";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/serviceRole";
import { logWarn } from "@/lib/logger";
import { notifyAdmins } from "@/services/notifications/push";

/**
 * Ek iş Fuwi kontrolü — sunucu tarafı. Fotoğraf özel kovaya yazılır, kontrol sonucu order_scope_changes.ai_review'a
 * işlenir; "yüksek" ya da "kapsam dışı" ise flagged=true olur ve admin bildirim alır. Tümü service role ile yapılır;
 * istemciye yalnızca imzalı, kısa ömürlü fotoğraf bağlantısı döner.
 */

export const EXTRA_PHOTO_BUCKET = "order-extra-photos";
/** Base64 veri bağlantısı üst sınırı (~2,2 MB görsel). İstemci 1280 px'e küçültür. */
export const MAX_EXTRA_PHOTO_DATA_URL = 3_000_000;
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export type ParsedPhoto = { dataUrl: string; buffer: Buffer; mime: "image/jpeg" | "image/png" | "image/webp" };

/** İstemciden gelen fotoğraf: tür, boyut ve sihirli bayt kontrolü. Geçersizse null (istek reddedilir). */
export function parseExtraPhoto(value: unknown): ParsedPhoto | null | "invalid" {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_EXTRA_PHOTO_DATA_URL) return "invalid";
  const match = DATA_URL.exec(value);
  if (!match) return "invalid";
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 64) return "invalid";
  const detected = detectImageMagicByteMimeType(new Uint8Array(buffer.subarray(0, 12)));
  const declared = `image/${match[1]}` as ParsedPhoto["mime"];
  if (detected !== declared) return "invalid";
  return { dataUrl: value, buffer, mime: declared };
}

export async function storeExtraPhoto(orderId: string, changeId: string, photo: ParsedPhoto): Promise<string | null> {
  const db = createSupabaseServiceRoleClient();
  if (!db) return null;
  const ext = photo.mime === "image/png" ? "png" : photo.mime === "image/webp" ? "webp" : "jpg";
  const path = `${orderId}/${changeId}-${randomUUID().slice(0, 8)}.${ext}`;
  const { error } = await db.storage.from(EXTRA_PHOTO_BUCKET).upload(path, photo.buffer, { contentType: photo.mime, upsert: false });
  if (error) { logWarn("Extra photo upload failed.", { message: error.message }); return null; }
  return path;
}

export async function signExtraPhotos(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const wanted = paths.filter((p): p is string => typeof p === "string" && p.length > 0);
  if (!wanted.length) return {};
  const db = createSupabaseServiceRoleClient();
  if (!db) return {};
  const { data } = await db.storage.from(EXTRA_PHOTO_BUCKET).createSignedUrls(wanted, 600);
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl && !item.error) out[item.path] = item.signedUrl;
  return out;
}

/** Kontrolü çalıştırır, sonucu kaydeder, gerekirse admin'e haber verir. Hata olursa kural sonucu kaydedilir; ek iş akışı durmaz. */
export async function runExtraReview(orderId: string, changeId: string, input: ExtraReviewInput, photoPath: string | null): Promise<ExtraReview> {
  let review: ExtraReview;
  try {
    review = await reviewExtra(input, hasAiProvider() ? req => requestStructuredJson(req) : null);
  } catch {
    review = reviewFromRules(input, Boolean(input.imageDataUrl));
  }
  const flagged = review.verdict === "high" || review.verdict === "out_of_scope";
  const db = createSupabaseServiceRoleClient();
  if (db) {
    const { error } = await db.from("order_scope_changes").update({ ai_review: review as unknown as Record<string, unknown>, flagged, photo_path: photoPath }).eq("id", changeId);
    if (error) logWarn("Extra review write failed.", { code: error.code });
  }
  if (flagged) notifyAdmins({
    title: review.verdict === "high" ? "Ek iş fiyatı yüksek görünüyor" : "Kapsam dışı ek iş önerildi",
    body: `${input.title.slice(0, 60)} · ${Math.round((input.unitPriceMinor * input.quantity) / 100)} ₺ · sipariş ${orderId.slice(0, 8).toUpperCase()}`,
    path: `/admin/orders/${orderId}`,
    entity: { type: "order", id: orderId },
    event: "extra_flagged",
  });
  return review;
}
