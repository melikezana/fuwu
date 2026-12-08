import { API_URL } from "./config";
import { getAccessToken } from "./supabase";

// Sunucu hata kodları → kullanıcıya gösterilen Türkçe metin (web: src/lib/commerce/api.ts ile aynı dil).
const messages: Record<string, string> = {
  unauthorized: "Devam etmek için giriş yap.",
  online_purchase_closed: "Satın alma geçici olarak kapalı.",
  card_payment_closed: "Kartla ödeme şu anda kapalı.",
  forbidden: "Bu işlem için yetkin yok.",
  order_not_found: "Sipariş bulunamadı.",
  invalid_selection: "Seçimlerini kontrol edip tekrar dene.",
  invalid_address: "Adresini kontrol et.",
  invalid_note: "Notun en fazla 500 karakter olabilir.",
  invalid_addons: "Ekstra seçimini kontrol et.",
  rate_limit: "Bir süre bekleyip tekrar dene.",
  too_many_holds: "Mevcut siparişini tamamlayıp tekrar dene.",
  too_many_open_orders: "Açık siparişlerin tamamlanınca yenisini verebilirsin.",
  contact_verification_required: "Sipariş için doğrulanmış e-posta veya telefon gerekiyor. Çıkış yapıp yeniden giriş yap.",
  slot_unavailable: "Bu saat artık uygun değil. Yeni bir saat seç.",
  offering_unavailable: "Hizmet şu anda satın alınamıyor.",
  price_changed: "Fiyat güncellendi. Güncel tutarı kontrol et.",
  fee_changed: "Toplam tutar güncellendi. Güncel tutarı kontrol et.",
  fee_consent_required: "Güncel ücretleri onayla.",
  hold_expired: "Rezervasyonun süresi doldu. Yeni bir saat seç.",
  payment_initializing: "Ödeme işlemi kontrol ediliyor. Siparişini takip et.",
  sandbox_unavailable: "Ödeme şu anda başlatılamadı. Biraz sonra tekrar dene.",
  legal_unavailable: "Ön bilgilendirme formu şu anda hazırlanamadı.",
  legal_acceptance_required: "Ön bilgilendirme formunu onaylaman gerekiyor.",
  legal_version_changed: "Sözleşme metni güncellendi. Uygulamayı güncelle.",
  legal_identity_incomplete: "Satıcı bilgileri tamamlanmadığı için bu hizmet şu anda satın alınamıyor.",
  early_start_consent_required: "Randevu cayma süresi içinde; hizmetin başlaması için onay gerekiyor.",
  pricing_unavailable: "Fiyat şu anda hesaplanamadı.",
  store_unavailable: "Müsait saatler şu anda okunamadı.",
  invalid_review: "Puan ve yorumunu kontrol et.",
  review_not_eligible: "Bu sipariş için değerlendirme yapılamıyor.",
  code_locked: "Bir süre bekleyip tekrar dene.",
  transition_forbidden: "Bu işlem şu anda yapılamaz.",
  presence_required: "Konum doğrulanamadı. İkinizin de konumu açık olmalı ve iş adresinde yan yana olmalısınız.",
  presence_closed: "Bu sipariş için konum paylaşımı kapalı.",
  face_verification_required: "İşe başlamadan önce Face ID / parmak izi ile doğrulama yapmalısın.",
  passkey_missing: "Profilinde kayıtlı Face ID cihazı yok. Usta Paneli > Profil'den bu telefonu ekle.",
  provider_required: "Bu işlem için usta hesabıyla giriş yapmalısın.",
  chat_closed: "Bu sipariş için mesajlaşma kapandı. Destek ekibine yazabilirsin.",
  call_closed: "Bu sipariş için arama kapandı.",
  call_unavailable: "Uygulama numarasıyla arama henüz açılmadı. Şimdilik mesaj gönderebilirsin.",
  call_failed: "Arama başlatılamadı. Biraz sonra tekrar dene ya da mesaj gönder.",
  phone_missing: "Aramak için iki tarafın da doğrulanmış cep telefonu olmalı. Mesaj gönderebilirsin.",
  rating_closed: "Bu sipariş için puanlama süresi doldu.",
  already_rated: "Bu siparişi zaten puanladın.",
  service_unavailable: "Hizmet şu anda kullanılamıyor. Biraz sonra tekrar dene.",
  network: "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.",
};

export class ApiError extends Error {
  constructor(public code: string, public status: number, message?: string) {
    super(message || messages[code] || "Bir sorun oluştu. Tekrar dene.");
  }
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const code = String((error as { message: unknown }).message);
    if (messages[code]) return messages[code];
  }
  return "Bir sorun oluştu. Tekrar dene.";
}

type Options = { method?: "GET" | "POST" | "DELETE"; body?: unknown; form?: FormData; auth?: boolean; query?: Record<string, string> };

/**
 * FUWU web API'sine istek. Giriş gerektiren uçlarda Supabase oturum anahtarı
 * "Authorization: Bearer" başlığıyla gider (web tarafında mobil oturum desteği gerekir).
 */
export async function api<T>(path: string, { method = "GET", body, form, auth = false, query }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (auth) throw new ApiError("unauthorized", 401);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const url = `${API_URL}${path}${query ? `?${new URLSearchParams(query).toString()}` : ""}`;
  let response: Response;
  try {
    response = await fetch(url, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  } catch {
    throw new ApiError("network", 0);
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const code = typeof data.error === "string" ? data.error : response.status === 401 ? "unauthorized" : "unknown";
    const message = typeof data.message === "string" ? data.message : undefined;
    throw new ApiError(code, response.status, messages[code] ?? message);
  }
  return data as T;
}
