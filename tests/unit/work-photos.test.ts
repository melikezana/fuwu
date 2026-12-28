import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";

vi.mock("@/lib/logger", () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock("@/lib/supabase/serviceRole", () => ({ createSupabaseServiceRoleClient: () => null }));

import { MAX_PHOTOS_PER_PHASE, WORK_NOTE_MAX, WORK_PHOTO_RETENTION_DAYS, isWorkPhase, normalizeWorkNote, parseWorkPhoto, sanitizeWorkPhoto, WorkPhotoFailure } from "@/services/commerce/work-photos";
import { awaitingConfirmationPush, workPhotoConsentPush, webPathFor } from "@/services/notifications/push";

describe("iş fotoğrafları — kurallar", () => {
  it("faz başına 2 fotoğraf, 30 gün saklama, 140 karakter not (kurucu kararı)", () => {
    expect(MAX_PHOTOS_PER_PHASE).toBe(2);
    expect(WORK_PHOTO_RETENTION_DAYS).toBe(30);
    expect(WORK_NOTE_MAX).toBe(140);
    expect(isWorkPhase("start") && isWorkPhase("finish")).toBe(true);
    expect(isWorkPhase("middle")).toBe(false);
  });

  it("not tek cümleye indirilir: boşluk/satır sonu sadeleşir, çok kısa ya da çok uzun not reddedilir", () => {
    expect(normalizeWorkNote("  Batarya  değişti,\n sızıntı testi yapıldı  ")).toBe("Batarya değişti, sızıntı testi yapıldı");
    expect(normalizeWorkNote("ok")).toBeNull();
    expect(normalizeWorkNote("a".repeat(141))).toBeNull();
    expect(normalizeWorkNote(42)).toBeNull();
    expect(normalizeWorkNote("a".repeat(140))).toHaveLength(140);
  });
});

describe("iş fotoğrafları — KVKK veri minimizasyonu", () => {
  async function photoWithExif() {
    // 2400x1800 kırmızı görsel + EXIF (GPS dahil) → sunucu bunları atmalı.
    const buffer = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: { r: 200, g: 40, b: 40 } } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Make: "TestPhone", Model: "X", Software: "cam" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "41/1 0/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "29/1 0/1 0/1" } } })
      .toBuffer();
    return buffer;
  }

  it("EXIF/GPS silinir, uzun kenar 1600 px'e iner, çıktı JPEG olur", async () => {
    const raw = await photoWithExif();
    const rawMeta = await sharp(raw).metadata();
    expect(rawMeta.exif).toBeTruthy();
    const parsed = parseWorkPhoto(`data:image/jpeg;base64,${raw.toString("base64")}`);
    expect(parsed && parsed !== "invalid").toBe(true);
    if (!parsed || parsed === "invalid") throw new Error("parse failed");
    const clean = await sanitizeWorkPhoto(parsed);
    const meta = await sharp(clean.buffer).metadata();
    expect(clean.mime).toBe("image/jpeg");
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(1200);
    expect(clean.buffer.includes(Buffer.from("TestPhone"))).toBe(false);
  });

  it("PNG girdisi de JPEG'e çevrilir; küçük görsel büyütülmez", async () => {
    const png = await sharp({ create: { width: 300, height: 200, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } } }).png().toBuffer();
    const parsed = parseWorkPhoto(`data:image/png;base64,${png.toString("base64")}`);
    if (!parsed || parsed === "invalid") throw new Error("parse failed");
    const clean = await sanitizeWorkPhoto(parsed);
    const meta = await sharp(clean.buffer).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width).toBe(300);
  });

  it("bozuk görsel 'image_processing_failed' ile reddedilir", async () => {
    const junk = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 0x5a)]);
    const parsed = parseWorkPhoto(`data:image/jpeg;base64,${junk.toString("base64")}`);
    if (!parsed || parsed === "invalid") throw new Error("parse failed");
    await expect(sanitizeWorkPhoto(parsed)).rejects.toBeInstanceOf(WorkPhotoFailure);
    await expect(sanitizeWorkPhoto(parsed)).rejects.toMatchObject({ code: "image_processing_failed" });
  });

  it("bildirimler adres, ad ya da fotoğraf içeriği taşımaz; usta bildirimi web'de sipariş sayfasına gider", () => {
    const consent = workPhotoConsentPush("Kombi bakımı", "40000000-0000-4000-8000-000000000001");
    expect(consent.body).toContain("izin verdi");
    expect(consent.data.path).toBe("/usta-is/40000000-0000-4000-8000-000000000001");
    expect(webPathFor(consent)).toBe("/orders/40000000-0000-4000-8000-000000000001");
    expect(awaitingConfirmationPush("Kombi bakımı", "x", { withPhotos: true }).body).toContain("fotoğrafları");
    expect(awaitingConfirmationPush("Kombi bakımı", "x").body).not.toContain("fotoğrafları");
  });
});
