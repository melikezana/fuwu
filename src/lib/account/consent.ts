/**
 * Telefonla hesap açılışı: ad soyad ve izinler.
 * Kullanım şartları kabulü ve ticari ileti (İYS) tercihi olay olarak kaydedilir; metin değişince sürüm artar.
 * Mobil uygulama aynı sürümü kullanır (fuwu-mobile/src/lib/profile.ts).
 */
export const ACCOUNT_TERMS_VERSION = "hesap-2026-12";

const FORBIDDEN = /[0-9<>{}[\]@#$%^&*=+_|\\/~`"!?;:]/;

/** Veritabanındaki kuralın aynısı: 2–80 karakter, rakam ve özel işaret yok, boşluklar sadeleşir. */
export function cleanFullName(value: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = value.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (name.length < 2) return { ok: false, error: "Adını ve soyadını yaz." };
  if (name.length > 80) return { ok: false, error: "Ad soyad en fazla 80 karakter olabilir." };
  if (FORBIDDEN.test(name)) return { ok: false, error: "Ad soyadda rakam ya da özel işaret olmamalı." };
  return { ok: true, name };
}

export const completeProfileErrors: Record<string, string> = {
  invalid_name: "Ad soyadda rakam ya da özel işaret olmamalı.",
  invalid_request: "Bilgiler kaydedilemedi. Sayfayı yenileyip tekrar dene.",
  rate_limited: "Çok sık deneme yapıldı. Biraz sonra tekrar dene.",
};
