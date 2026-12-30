import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { logWarn } from "@/lib/logger";
import { assertSameOrigin, boundRequestBody, RequestBoundaryError } from "@/lib/security/requestBoundary";

const requests = new AsyncLocalStorage<string>();
export const commerceRequestId = () => requests.getStore() ?? randomUUID();

const errors: Record<string, [number, string]> = {
  schema_missing: [503, "Hizmet mağazası şeması güncel değil. Kurulum kontrol edilmeli."],
  invalid_scope: [400, "Hizmet kapsamı en fazla 2000 karakter olabilir."],
  unauthorized: [401, "Devam etmek için giriş yap."],
  online_purchase_closed: [503, "Satın alma geçici olarak kapalı."],
  forbidden: [403, "Bu işlem için yetkin yok."],
  transition_forbidden: [403, "Bu işlem için yetkin yok."],
  account_suspended: [403, "Hesabın askıya alındı. Sipariş, mesaj ve yayın geçici olarak kapalı; destek ekibine yaz."],
  order_not_found: [404, "Sipariş bulunamadı."],
  payment_not_found: [404, "Ödeme kaydı bulunamadı."],
  invalid_selection: [400, "Seçimlerini kontrol edip tekrar dene."],
  invalid_address: [400, "Adresini kontrol et."],
  invalid_completion_code: [400, "Tamamlama kodunu kontrol et."],
  invalid_service_code: [400, "Kod doğrulanamadı. Müşteri yeni kod ve randevuyu kontrol etmeli."],
  presence_required: [409, "Konum yan yana görünmüyor. İki tarafın da konumu açık olmalı. Konum çalışmıyorsa müşteri sipariş sayfasındaki \"Usta yanımda, kodu göster\" ile kodu açabilir."],
  code_limit: [429, "Bu sipariş için çok sayıda kod istendi. Sipariş sayfasından destek iste."],
  presence_closed: [409, "Bu sipariş için konum paylaşımı kapalı."],
  stale_location: [409, "Konum ölçümü eski; cihaz yeni bir konum alınca tekrar gönderilir."],
  face_verification_required: [409, "Yola çıkmadan ve işe başlamadan önce Face ID / parmak izi ile doğrulama yapmalısın."],
  passkey_missing: [409, "Profilinde kayıtlı Face ID cihazı yok. Usta Paneli > Profil'den bu telefonu ekle."],
  passkey_failed: [400, "Face ID doğrulanamadı. Tekrar dene."],
  passkey_expired: [409, "Doğrulamanın süresi doldu. Tekrar dene."],
  passkey_unsupported: [400, "Bu cihaz veya tarayıcı Face ID / parmak izi doğrulamasını desteklemiyor."],
  provider_required: [403, "Bu işlem için usta hesabıyla giriş yapmalısın."],
  chat_closed: [409, "Bu sipariş için mesajlaşma kapandı. Destek ekibine yazabilirsin."],
  call_closed: [409, "Bu sipariş için arama kapandı."],
  call_unavailable: [503, "Uygulama numarasıyla arama henüz açılmadı. Şimdilik mesaj gönderebilirsin."],
  call_failed: [503, "Arama başlatılamadı. Biraz sonra tekrar dene ya da mesaj gönder."],
  phone_missing: [409, "Aramak için iki tarafın da doğrulanmış cep telefonu olmalı. Mesaj gönderebilirsin."],
  rating_closed: [409, "Bu sipariş için puanlama süresi doldu."],
  already_rated: [409, "Bu siparişi zaten puanladın."],
  scope_approval_required: [409, "Ek iş önerisi müşteri tarafından yanıtlanmalı."],
  extra_pending: [409, "Önceki ek iş için müşterinin yanıtını bekle."],
  extra_out_of_scope: [400, "Bu kalem ev hizmeti kapsamında değil; FUWU üzerinden eklenemez."],
  image_invalid: [400, "Fotoğraf okunamadı. JPEG, PNG ya da WebP (en fazla 2 MB) seç."],
  completion_code_locked: [429, "Bir süre bekleyip tekrar dene."],
  code_locked: [429, "Bir süre bekleyip tekrar dene."],
  too_many_holds: [429, "Mevcut siparişini tamamlayıp tekrar dene."],
  contact_verification_required: [403, "Sipariş için doğrulanmış e-posta veya telefon gerekiyor. Çıkış yapıp yeniden giriş yap."],
  rate_limit: [429, "Bir süre bekleyip tekrar dene."],
  payload_too_large: [413, "Gönderilen veri çok büyük."],
  slot_unavailable: [409, "Bu saat artık uygun değil. Yeni bir saat seç."],
  offering_unavailable: [409, "Hizmet şu anda satın alınamıyor."],
  price_changed: [409, "Fiyat güncellendi. Güncel tutarı kontrol et."],
  fee_changed: [409, "Toplam tutar güncellendi. Güncel tutarı kontrol et."],
  fee_consent_required: [409, "Güncel ücretleri onayla."],
  idempotency_conflict: [409, "Bu işlem farklı seçimlerle kullanıldı. Siparişini kontrol et."],
  hold_expired: [409, "Rezervasyonun süresi doldu. Yeni bir saat seç."],
  payment_initializing: [409, "Ödeme işlemi kontrol ediliyor. Siparişini takip et."],
  payment_verification_failed: [502, "Ödeme sonucu doğrulanamadı. Siparişini takip et."],
  payment_update_failed: [503, "Ödeme sonucu kaydedilemedi. Siparişini takip et."],
  invalid_service_variant: [400, "Hizmet paketini kontrol et."],
  invalid_district: [400, "Hizmet bölgesini kontrol et."],
  invalid_hours: [400, "Çalışma saatlerini kontrol et."],
  selection_conflict: [409, "Bu seçimle başka bir kayıt var. Seçimlerini kontrol et."],
  server_payment_only: [403, "Ödeme sonucu sunucuda doğrulanmalı."],
  invalid_addons: [400, "Ekstra seçimlerini kontrol et."],
  invalid_payment_method: [400, "Ödeme yöntemini seç."],
  invalid_note: [400, "Ustaya not en fazla 500 karakter olabilir."],
  pay_at_door_closed: [503, "Kapıda ödeme şu anda kapalı."],
  card_payment_closed: [503, "Online kartla ödeme henüz açılmadı. Ödeme açıldığında siparişini tamamlayabilirsin."],
  too_many_open_orders: [429, "Aynı anda en fazla 3 açık kapıda ödemeli siparişin olabilir."],
  legal_identity_incomplete: [409, "Satıcı bilgileri eksik olduğu için bu hizmet şu anda satın alınamıyor."],
  legal_version_changed: [409, "Sözleşme metni güncellendi. Sayfayı yenileyip güncel metni onayla."],
  early_start_consent_required: [400, "Randevun cayma süresi içinde; hizmetin bu tarihte başlamasını onaylamalısın."],
  legal_acceptance_required: [400, "Ön bilgilendirme formunu ve mesafeli hizmet sözleşmesini onaylamalısın."],
  active_orders: [409, "Süren siparişin var. Hesabını silmeden önce siparişin tamamlanmalı ya da iptal edilmeli."],
  admin_account: [403, "Yönetici hesapları uygulamadan silinemez. Destek ekibine yaz."],
  confirmation_required: [400, "Onay alınamadı. Tekrar dene."],
  account_delete_unavailable: [503, "Hesap silme şu anda yapılamıyor. Biraz sonra tekrar dene ya da destek ekibine yaz."],
  member_limit: [409, "Ekibine en fazla 10 kişi ekleyebilirsin."],
  invite_invalid: [409, "Davet bağlantısı geçersiz ya da kullanılmış. Ustandan yeni bağlantı iste."],
  invite_expired: [409, "Davet bağlantısının süresi dolmuş. Ustandan yeni bağlantı iste."],
  already_member: [409, "Bu hesap zaten bir usta profiline ya da başka bir ekibe bağlı."],
  own_team: [409, "Kendi ekibine üye olarak katılamazsın."],
  team_member_not_found: [404, "Ekip üyesi bulunamadı."],
  face_not_registered: [409, "Bu kişi henüz kendi telefonunda Face ID kaydetmedi. Önce Ekip sayfasından cihazını eklemesi gerekiyor."],
  order_locked: [409, "Usta yola çıkıp işe başladıktan sonra atama değiştirilemez."],
  ai_unavailable: [503, "Fuwi şu anda bu işlemi yapamıyor. Biraz sonra tekrar dene."],
  store_text_invalid: [400, "Hizmetlerini, fiyatlarını ve çalıştığın ilçeleri birkaç kelimeyle yaz (en fazla 1500 karakter)."],
  invalid_days: [400, "İzin günleri kaydedilemedi. Bugünden en fazla 60 gün ileriye, bir seferde en fazla 7 gün ekleyebilirsin."],
  assistant_text_invalid: [400, "Sorunu birkaç kelimeyle yaz (en fazla 300 karakter)."],
  provider_not_found: [404, "Usta profilin bulunamadı. Önce usta başvurunu tamamla."],
  support_message_not_found: [404, "Destek mesajı bulunamadı."],
  // İş fotoğrafları (KVKK izni, faz başına 2 fotoğraf, tek cümle not)
  consent_required: [409, "Müşteri henüz fotoğraf izni vermedi."],
  phase_full: [409, "Bu aşama için 2 fotoğraf sınırına ulaşıldı."],
  phase_closed: [409, "Başlangıç fotoğrafı artık eklenemez; bitiş fotoğrafı ekle."],
  image_processing_failed: [422, "Fotoğraf işlenemedi; başka bir kare dene."],
  note_invalid: [400, "Not 3–140 karakter arası tek cümle olmalı."],
  photo_not_found: [404, "Fotoğraf bulunamadı."],
  storage_unavailable: [503, "Depolama şu anda kullanılamıyor. Biraz sonra tekrar dene."],
};

// Codes are an exact allowlist. SQL details, processor messages and user input never pass through.
const safeCodes = new Set([
  ...Object.keys(errors), "sandbox_unavailable", "store_unavailable", "pricing_unavailable",
  "variant_unavailable", "invalid_order", "invalid_store", "invalid_capacity", "invalid_variant",
  "invalid_review", "review_not_eligible", "invalid_signature", "invalid_callback", "invalid_token",
  "invalid_payload", "missing_conversation_id", "missing_payment_id", "supabase_not_configured",
  "favorites_unavailable", "expiry_failed", "health_evidence_failed", "service_unavailable", "legal_unavailable",
]);

export function commerceDatabaseError(error: { code?: string; message?: string }) {
  if (["PGRST202", "42883", "42P01", "42703"].includes(error.code ?? "")) return "schema_missing";
  if (error.message && safeCodes.has(error.message)) return error.message;
  if (error.code === "42501") return "forbidden";
  if (error.code === "23505") return "selection_conflict";
  if (error.code === "23503" || error.code === "23514" || error.code?.startsWith("22")) return "invalid_selection";
  return "service_unavailable";
}

export function withCommerceApi<T extends unknown[]>(handler: (request: NextRequest, ...args: T) => Promise<Response>) {
  return async (request: NextRequest, ...args: T) => requests.run(randomUUID(), async () => {
    const requestId = commerceRequestId();
    let response: Response;
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        const processorCallback = ["/api/commerce/payment-callback", "/api/payments/iyzico/webhook"].includes(request.nextUrl.pathname);
        if (!processorCallback) assertSameOrigin(request);
        const body = await boundRequestBody(request);
        request = new NextRequest(request.url, { method: request.method, headers: request.headers, body });
      }
      response = await handler(request, ...args);
    }
    catch (error) {
      if (error instanceof RequestBoundaryError) response = NextResponse.json({ error: error.code }, { status: error.status });
      else {
      logWarn("Commerce API request failed.", { requestId, classification: "dependency_or_internal_failure" });
      response = NextResponse.json({ error: "service_unavailable" }, { status: 503 });
      }
    }
    if (response.status >= 400) {
      const body = await response.clone().json().catch(() => null);
      const code = typeof body?.error === "string" && safeCodes.has(body.error) ? body.error : "service_unavailable";
      const known = errors[code];
      const status = known?.[0] ?? (code === "service_unavailable" || code === "supabase_not_configured" ? 503 : response.status);
      logWarn("Commerce API returned an error.", { requestId, code, status });
      const headers = new Headers();
      for (const name of ["retry-after", "ratelimit-limit", "ratelimit-remaining", "ratelimit-reset", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset"]) {
        const value = response.headers.get(name); if (value) headers.set(name, value);
      }
      response = NextResponse.json({ error: code, code, message: known?.[1] ?? (status < 500 ? "İşlem tamamlanamadı. Seçimlerini kontrol et." : "Hizmet geçici olarak kullanılamıyor. Lütfen tekrar dene."), requestId }, { status, headers });
    }
    response.headers.set("x-request-id", requestId);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  });
}
