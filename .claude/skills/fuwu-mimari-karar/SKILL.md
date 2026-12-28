---
name: fuwu-mimari-karar
description: FUWU'nun mevcut yığını içinde teknik karar (ADR) — Next.js 16 / Vercel, Supabase (RLS, pg_cron), Expo SDK 58, Sentry, iyzico sandbox. "Neyle yapmalıyım?" yerine kullan; yığın değişikliği önermez.
---
Yığın sabit: Next.js 16.4.6 (Vercel sin1) · Supabase Postgres 17 + Auth + Storage + pg_cron/pg_net · Expo SDK 58 müşteri uygulaması (`mobil-uygulama` dalı) · Expo Push + Web Push · Netgsm (anahtar girilince) · OpenAI/Anthropic (Fuwi) · iyzico sandbox (canlı kapalı). Yeni ücretli servis, yeni altyapı ve yığın değişimi **kurucu onayı** ister.

ADR şablonu (`docs/adr/ADR-<no>-<slug>.md`):
1. **Bağlam**: hangi ihtiyaç, hangi kullanıcı, hangi kısıt (pilot, para yok, KVKK).
2. **Seçenekler** (2–3): mevcut yığınla çözüm önce. Her biri için: kod yolu `[BULUNDU]`, çaba (kişi-gün), risk, geri alınabilirlik.
3. **Karar** + gerekçe. Veritabanına dokunuyorsa: migration adı, RLS politikası, her FK'ya indeks, `SECURITY DEFINER` ise `docs/security/security-definer-matrix.json`, eski finans tabloları (`orders`, `order_payments`, `payouts`, `disputes`, `webhook_events`) değişmez.
4. **Güvenlik**: service role anahtarı istemciye inmez; yetki sunucuda; girdi doğrulama (zod/`strict*`); oran sınırı; aynı-köken.
5. **Test kapısı**: hangi test (unit / security / trust-db-checks / e2e) kararı korur.
6. **Mobil etkisi**: Expo tarafında native modül gerekiyorsa development build gerekir (Expo Go yetmez); `app.json` izin metni Türkçe.
7. Kuruca: 3 cümle — ne seçildi, neden, ne zaman geri döneriz.
