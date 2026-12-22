# FUWU — Bilinen Sorunlar ve Kod Denetimi (15 Aralık 2026; son ek 23 Aralık)

Sınıflandırma: **P0** güvenlik/veri kaybı/lansman engeli · **P1** temel akış bozuk · **P2** performans/erişilebilirlik/dönüşüm · **P3** ikincil.
Durum: AÇIK / KAPALI / KURUCU (yalnızca kurucu çözebilir) / KABUL (bilinçli karar).

## Envanter (gerçek, 15 Aralık)
- Sayfalar: 63 (`find src/app -name page.tsx`). API uçları: 51 (`route.ts`). Veritabanı tabloları: 64 `create table` (hepsinde RLS + açık politika; `audit-advisor-db-checks`). Migration: 110 (zincir 3 modda test ediliyor). E2E dosyası 18 (CI çıktısı: 45 koşum).
- Yığın: Next.js 16.4.6 (Vercel sin1), Supabase (Postgres 17, Auth, Storage, pg_cron/pg_net), Expo SDK 58 müşteri uygulaması, Sentry, iyzico sandbox (canlı kapalı), Netgsm (anahtar girilmedi), OpenAI (anahtar üretimde).
- Üretim bağımlılığı: 17 (0 açık), geliştirme: 26.

## P0 — yok
Pentest 80/80, statik güvenlik 168 kontrol, RLS/definer matrisi 76 DB kontrolü, canlı güvenlik başlıkları A+ (securityheaders.com, 14 Aralık). Service-role anahtarı istemciye sızmıyor (statik tarama).

## P1 — yok
Müşteri, usta ve admin uçtan uca akışları CI'da (45 e2e, seri + 2 işçi) geçiyor. Son iki koşuda görülen iki işçili dalgalanma (usta başvurusu formu yeniden bağlanıyor) `submitProviderApplication` yardımcısıyla kapatıldı.

## P2
| # | Sorun | Durum | Not |
|---|---|---|---|
| 1 | /services görsel teslimi: Lighthouse "image delivery" ~325 KiB tasarruf (kart görselleri) | AÇIK | Performans 100 olsa da yavaş 4G'de veri; next/image `sizes` ayarı ve WebP/AVIF kaynak kontrolü |
| 2 | Render-blocking istek ~410 ms (Google Fonts) | AÇIK | `next/font` ile self-host; CLS 0 korunmalı |
| 3 | Gerçek kullanıcı (CrUX) verisi yok | KABUL | Trafik az; Search Console doğrulaması KURUCU |
| 4 | PWA'da eklenmiş ikon güncellenmiyor | KABUL | Tarayıcı davranışı; uygulama yeniden eklenince düzelir |
| 5 | Yapay zekâ maliyeti ölçülmüyor (token/istek) | AÇIK | `ai_analyses` token kolonu + kurucu paneli; önce OpenAI usage alanı loglanmalı |
| 6 | İki işçili e2e koşusu `next dev` Fast Refresh yüzünden ara ara farklı testte dalgalanıyor (seri koşu her seferinde 46/46) | AÇIK | Üretim derlemesiyle koşma denendi (d600d59): auth OTP yakalama ve çift `select[name=category]` gibi dev'e özgü varsayımlar kırıldı → geri alındı. Çözüm: testleri prod moduna uyarlayıp runner'ı `next start`'a taşımak (ayrı PR) |

## P3
| # | Sorun | Durum | Not |
|---|---|---|---|
| 1 | Geliştirme bağımlılığı glob/minimatch (storybook, eslint) 2 orta seviye uyarı | KABUL | Üretim paketine girmiyor; CI yalnızca high/critical'da kırılır |
| 2 | Eski geçici dal `gorsel-temel/kalite-denetimi` | KURUCU | API ile dal silme engelli |
| 3 | Yorum için usta yanıtı yok | KAPANDI | PR #50: `review_reply`, usta panelinde form, profilde görünür |
| 4 | Varış penceresi (ör. 10:00–10:30) gösterilmiyor | KAPANDI | PR #50: sipariş ekranında CONFIRMED iken HH:MM–HH:MM+30 |
| 5 | Mobil uygulamada usta ekranları yok (usta web paneli kullanır) | KABUL | Pilot kararı |
| 6 | Usta yorum yanıtı için admin moderasyon RPC'si yok (yanıt anında yayımlanır) | AÇIK | PR #50 denetimi; `admin_clear_review_reply(uuid, reason)` + matris kaydı planlı |
| 7 | `ai_usage` yalnızca başarılı yanıtta yazılır; `ai-output-invalid` (200 ama JSON yok) çağrıları maliyete girmez; Anthropic cache_creation giriş fiyatından sayılır (gerçek 1,25×) | AÇIK | PR #50 denetimi; küçük eksik sayım |
| 8 | Bakım hatırlatması `sent_at` gönderimden önce yazılır; push başarısız olsa da "gönderildi" görünür (order_reminders ile aynı desen) | AÇIK | `sendToUser` sonucuna göre `sent_at` geri alma RPC'si planlı |
| 9 | `fuwu_private.kick_maintenance_reminders` `order_reminder_endpoint` ayarının `/api/cron/order-reminders` ile bitmesine bağlı; pg_cron izole testte yok | KABUL | Ayar değişirse sessiz no-op; prod'da job aktif doğrulandı |
| 10 | `home_maintenance_reminders`, `ai_usage`, yeni RPC'ler `Database` tiplerinde yok (`as never`) | AÇIK | Tip üretimi ayrı PR |

## Kurucu engel listesi
- Şirket → iyzico canlı → kart tahsilatı/emanet/iade matrisi.
- Netgsm anahtarları (maskeli arama, SMS OTP).
- Apple/Google geliştirici hesapları; EAS build (ikonlar güncel).
- Supabase Auth "Leaked password protection".
- Google Search Console; Sentry projesi DSN (varsa) kontrolü.
- Garanti politikası kararı (7 gün tekrar ziyaret?) — hukuki metinle birlikte.

## Kaldırılanlar / temizlik
- 14 Aralık: gereksiz dosyalar silindi, `make-admin.mjs` scripts'e taşındı (e-posta kaldırıldı), `artifacts/qa` gitignore.
- Ölü kod taraması: `knip`/`ts-prune` kurulmadı (ek bağımlılık); ESLint `no-unused-vars` + TypeScript `noUnusedLocals` geçiyor.

## Ek — 22–23 Aralık (Fuwi zekâ katmanı + persona denetimi)

Kapanan: Fuwi bilgi tabanı (10 kategori/42 arıza), acil durum/kapsam dışı/istem enjeksiyonu kuralları, geri bildirim döngüsü ve `/admin/ai` (PR #75–#76); hizmet kartlarında "Bana usta bul", 44px dokunma alanları, usta paneli nötr yükleme etiketi (PR #77, rapor: `docs/ux/PERSONA_AUDIT_2026-12-23.md`).

| # | Sorun | Öncelik | Durum | Not |
|---|---|---|---|---|
| 11 | OpenAI kredisi bitti (`operations_health_checks.ai_openai` false, 22 Aralık), Anthropic anahtarı 401 → Fuwi yalnızca kural tabanlı; fotoğraf analizi yok | P1 | KURUCU | Kredi + Vercel'de anahtar yenileme; sonra canlı model değerlendirmesi yeniden koşulur |
| 12 | Sitede telefon ya da WhatsApp bağlantısı yok (esnaf personası için güven açığı) | P2 | KURUCU | İş hattı / WhatsApp Business numarası verilince altbilgi, iletişim ve sipariş sayfasına eklenecek |
| 13 | 5 usta başvurusu onay bekliyor → canlıda satışa açık hizmet yok, tüm kartlar "Bana usta bul" | P1 | KURUCU | Admin panelinden onay |
| 14 | Ana sayfa kategori etiketleri 12,5px, dil çipleri 36px; usta başvurusu etiketleri 12px | P3 | AÇIK | Görsel temel değişikliği gerektirir |
| 15 | `e2e/ux-audit.ts` ilk ekranda `<a>` biçimli ana düğmeyi saymıyor (yanlış negatif) | P3 | AÇIK | Ölçüm iyileştirmesi |
