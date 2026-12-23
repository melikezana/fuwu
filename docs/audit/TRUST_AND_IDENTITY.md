# FUWU — Güven ve Kimlik Raporu (23 Aralık 2026)

Bu dosya üç alt raporu birleştirir: kimlik doğrulama (passkey/Face ID), canlı konum, mesajlaşma ve arama güvenliği.
Önem: P0 canlıyı engeller · P1 yüksek · P2 kalite · P3 sonraki sürüm. Durumlar: PASS / FAIL / BLOCKED / NOT TESTED /
PARTIALLY IMPLEMENTED.

## A. Kimlik doğrulama ve passkey (NIST 800-63-4, W3C WebAuthn L3, SimpleWebAuthn)

İlke: **cihaz doğrulaması ≠ kimlik ispatı.** FUWU'da Face ID/parmak izi, kayıtlı cihazın o an sahibinin elinde olduğunu
gösterir (AAL2 benzeri); kişinin gerçek kimliği ayrı kanıtlarla (telefon, e-posta, belge, admin incelemesi) kurulur.
Arayüz bunu "Face ID cihaz onayıdır, kimlik doğrulaması gibi gösterilmez" kuralıyla uygular (CLAUDE.md).

| # | Bulgu | Önem | Dosya:satır | Durum | Çözüm |
|---|---|---|---|---|---|
| I-01 | E-posta yedek yolu yalnızca `auth.users.last_sign_in_at` son 3 dk şartına bakıyordu; herhangi bir sebeple yeni giriş yapmış usta niyet bildirmeden "cihaz onayı" alıyordu | P1 | `src/services/trust/passkeys.ts` (verifyStartByEmail) | FIXED (PR #83) | `trust_reauth_intents`: kod gönderilmeden önce sipariş+amaç+kullanıcıya bağlı niyet; yeniden giriş niyetten sonra ve 10 dk içinde; tek kullanımlık; denetim kaydında intent id |
| I-02 | Passkey onayı önceki e-posta satırını ezerken `method`/`user_id` güncellenmiyordu → satır "email" görünürken `passkey_id` doluydu | P2 | `passkeys.ts` verifyStart upsert | FIXED (PR #83) | upsert `method:'passkey', user_id` yazar; check kısıtı iki yolu ayırır |
| I-03 | Sınama tek kullanımlık, süreli, kullanıcı+amaç+siparişe bağlı; `requireUserVerification: true`; imza sayacı güncellenir | — | `passkeys.ts:87-107,156,236-244` | PASS | — |
| I-04 | RP ID istek host'undan (`www.` kırpılarak); origin `request.url` | — | `passkeys.ts:42-45` | PASS | Vercel host başlığı güvenilir; çoklu alan adı eklenirse izin listesi gerekir (P3) |
| I-05 | Cihaz ekleme/kaldırma: yalnızca profil sahibi/ekip üyesi; audit_logs | — | `passkeys.ts` register/revoke | PASS | Kaldırma öncesi yeniden doğrulama (step-up) yok (P2) |
| I-06 | Hesap kurtarma: Supabase e-posta bağlantısı; passkey kaybında e-posta yedek yolu | — | — | PARTIALLY IMPLEMENTED | Kurtarma sonrası cihazların otomatik iptali ve bildirim yok (P2) |
| I-07 | Gerçek cihazlar: iPhone Safari, Android Chrome, PWA, uygulama içi tarayıcı | — | — | NOT TESTED | Sanal doğrulayıcı (Playwright CDP) ile e2e geçiyor; gerçek cihaz tatbikatı kurucu/ekip ile |
| I-08 | Canlılık/yüz eşleştirme (liveness, PAD) | — | — | N/A (bilinçli yok) | KVKK m.6 özel nitelikli veri; açık rıza + VERBİS + etki analizi olmadan başlanmaz; alternatif: belge + telefon + admin görüşmesi (mevcut) |
| I-09 | Usta onayı ≠ kimlik doğrulaması: rozet mantığı | — | `src/lib/providers/*` (unit `provider-quality.test.ts:18`) | PASS | "verified-master" eski bayraktan üretilmez |

## B. Canlı konum (Core Location / Android Location ilkeleri, Supabase)

| # | Bulgu | Önem | Dosya:satır | Durum | Çözüm |
|---|---|---|---|---|---|
| L-01 | GPS ölçüm zamanı sunucuya gitmiyordu; `recorded_at=now()` → tarayıcı önbelleğindeki eski ölçüm "güncel" yazılabiliyordu | P1 | `PresencePanel.tsx:15`, `20261201000100:67-90` | FIXED (PR #83) | `measured_at` (istemci `position.timestamp`), 90 sn üstü → `stale_location`, gelecek zaman → geçersiz; tazelik `measured_at` ile |
| L-02 | Şüpheli konum sıçraması (taklit konum) işaretlenmiyordu | P2 | aynı | FIXED (PR #83) | 50 m/sn üstü ve 300 m üstü sıçrama `suspicious=true`; `presence_state.provider_suspicious`; akışı durdurmaz, admin sinyali |
| L-03 | GPS tek başına fiziksel bulunma kanıtı sayılmıyor | — | `issue_door_code`: yakınlık VEYA müşteri beyanı + kapı kodu; başlatma Face ID + kod | PASS | — |
| L-04 | Sipariş kapanınca konum silinir | — | `fuwu_private.purge_presence` tetikleyici (`20261201000100:189-198`) | PASS | — |
| L-05 | Ekran kilidi/arka plan: web'de OS kısıtı; Wake Lock + görünürlükte devam (PR #66 açık) | P2 | `PresencePanel.tsx` | PARTIALLY IMPLEMENTED | PR #66 main'in 44 commit gerisinde; yeniden tabanlanıp CI'dan geçirilmeli |
| L-06 | ETA | — | arrival stage bildirimi "~X dk" | PARTIALLY IMPLEMENTED | Gerçek trafik verisi yok; "yaklaşık" etiketi korunmalı (OSRM/MapLibre ileride, P3) |
| L-07 | Realtime kanal yetkilendirmesi | — | Yoklama modeli; Realtime yok | N/A | Realtime'a geçişte `realtime.messages` RLS zorunlu |
| L-08 | İnternet kopması, izin kapatma, pil tasarrufu | — | 8 sn zaman aşımıyla konumsuz devam; sunucu kuralı yine uygulanır | PASS (kod) · NOT TESTED (cihaz) | — |

## C. Kapı kodu ve hizmet onayı

PASS (90/100): CSPRNG + rejection sampling (`20261210000200:32-37`), bcrypt (`hash_code`), tek kullanım (`consumed_at`),
5 yanlış deneme + kilit, 2 dk yeniden üretim, 8 üretim sınırı (audit sayacı), usta kimliğine bağlı
(`issued_provider_id`), `for update` kilitleri, kod yalnızca müşteriye döner, hizmet bitişi ≠ müşteri onayı ≠ ödeme
(ayrı sütunlar `service_completed_at`, `customer_confirmed_at`, `payment_status`). Kanıt: direct-purchase-db-checks
(48 olumsuz kontrol: yanlış kod, kilit, uzak konum, eski konum, kaba konum, ekip değişimi).

## D. Mesajlaşma ve arama

| # | Bulgu | Önem | Dosya | Durum | Çözüm |
|---|---|---|---|---|---|
| M-01 | Maskeleme ayraçlı/noktalı numara ve @hesap kaçırıyordu | P1 | `redact_contact` (`20261202000200:64-72`) | FIXED (PR #83) | 10+ rakam ayraçlı desen, @hesap; saat/fiyat/kat/112 korunur (DB kontrolü) |
| M-02 | Sayfalama: son 200 mesaj, geriye cursor yok | P2 | `order_chat_list` | PARTIALLY IMPLEMENTED | `p_before` parametresi + istemci "daha eski" düğmesi |
| M-03 | Gerçek zamanlı değil (yoklama); teslim durumu yok (yalnızca okundu) | P2 | `OrderChatInbox.tsx` | PARTIALLY IMPLEMENTED | Supabase Realtime + RLS politikası ya da yoklama aralığını görünürlükle ayarlama |
| M-04 | Kötüye kullanım bildirimi ve engelleme yok | P2 | — | MISSING | `order_chat_reports` + admin kuyruğu |
| M-05 | Yalnızca taraflar yazar/okur; sipariş kapanınca 24 sa sonra yazma kapanır; 20/dk sınır | — | `order_chat_send/list` | PASS | Admin erişimi: yalnızca service role üzerinden, günlüklenmeli (P2) |
| M-06 | Sohbet içeriği modele/üçüncü tarafa gitmiyor | — | kod taraması: `order_messages` AI yollarında yok | PASS | — |
| C-01 | Netgsm linkup: numaralar yalnızca sunucuda, istemciye dönmez; "Ara" düğmesi yapılandırmaya bağlı | — | `services/commerce/calls.ts` | PASS (kod) | — |
| C-02 | Canlı arama testi | — | — | BLOCKED | Ücretli; kurucu onayıyla 1 test araması + log kanıtı |
| C-03 | Çağrı yaşam döngüsü (cevaplandı/cevapsız/bitti) ve webhook imzası | P2 | — | MISSING | Netgsm CDR/webhook entegrasyonu; `order_call_requests.status` genişletme |
| C-04 | Şifre sorgu dizesinde (sağlayıcı API) | P3 | `calls.ts:64` | PASS (HTTPS, log yok) | Sağlayıcıdan header kimlik seçeneği |

## Kalan riskler (özet)

Gerçek cihaz testleri (I-07, L-08), canlı arama (C-02), hesap kurtarma sertleştirme (I-06), mesajlaşma P2'leri.
