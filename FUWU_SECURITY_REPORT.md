# FUWU — Güvenlik Raporu (15 Aralık 2026)

| Alan | Durum | Kanıt |
|---|---|---|
| Broken access control / IDOR | PASS | pentest 81/81 (oturumsuz/yabancı sipariş/usta kayıtları 401-404), RLS tüm 64 tabloda + açık politika (DB zinciri) |
| Yetki yükseltme (rol değişimi) | PASS | roller DB'de; `current_user_is_admin()`; admin RPC'ler forbidden testli |
| XSS / CSP | PASS | nonce + strict-dynamic CSP; securityheaders.com A+ (14 Ara); Lighthouse Best Practices 100 |
| CSRF | PASS | aynı-köken zorunlu tüm POST'larda (12 uç pentestte, yeni analitik ucu dahil) |
| SQL injection | PASS | parametreli RPC/`from()`; ham SQL yok |
| SSRF | PASS | sunucu dış istek yalnızca sabit alan adlarına (OpenAI, Expo, Netgsm, Sentry); pg_net yalnızca `app_settings` regex'iyle |
| Auth bypass / session | PASS | Supabase Auth; `/api/auth/handoff` kod gerektirir; güvenli çıkış |
| Mass assignment | PASS | allowlist gövdeler; `trackProductEvent` alan allowlist + CHECK |
| Brute force / API abuse | PASS | oran sınırı (Redis), kapı kodu 5 deneme kilidi, yapay zekâ saatlik bütçe; 130 istekte 429 |
| Dosya yükleme | PASS | boyut sınırı, tür kontrolü, Storage RLS, EXIF temizliği (ImageUploader) |
| Bağımlılık açıkları | PASS (prod 0) · P3 (dev 2 orta, storybook/eslint glob) | `npm audit` CI kapısı (high/critical kırar) |
| Gizli anahtar sızıntısı | PASS | statik tarama; gitleaks CI tüm geçmişte temiz (PR #48) |
| Webhook sahteciliği | PASS | iyzico imza doğrulama; idempotent kayıt |
| Yarış koşulları | PASS | DB: aynı slot/kod eşzamanlı tüketim testi (tek kazanan) |
| Prompt injection | PASS | `isDirectInjectionAttempt` + analiz; canlıda doğrulandı |
| Kişisel veri sızıntısı | PASS | numarasız iletişim; konum geçmişi yok; analitikte doğrudan tanımlayıcı yok, kimlik 90 günde silinir; admin yazışma erişimi yalnızca uyuşmazlıkta ve kayıtlı |
| Face ID / WebAuthn | PASS | tek kullanımlık sınama, 10 dk onay, ekip kuralı, yola çıkış + kapı |

Açık/kurucu: Supabase "Leaked password protection", Netgsm anahtarları, Sentry DSN doğrulaması. Production'da saldırı testi yapılmadı (yalnızca yerel/izole + başlık taraması).
Hukuk: KVKK/mesafeli sözleşme/ön bilgilendirme/çerez metinleri canlı; ürün analitiği maddesi ve garanti politikası uzman incelemesi ister (FUWU_FOUNDER_ACTIONS.md).

## Ek: Yapay zekâ sınırı (15 Aralık, tam tarama)
- Model yalnızca şemaya uyan JSON üretir; veritabanı, dosya ya da ağ aracı yoktur (`tests/unit/ai-security-boundary.test.ts` her iki sağlayıcının yükünü kilitler). Usta araması, sipariş ve kullanıcı verisi modelden sonra sunucuda, oturumun yetkisiyle çalışır.
- Modele giden kullanıcı verisi `<kullanici_verisi>` etiketiyle veri olarak işaretlenir, kimlik/kart bilgisi gönderilmeden önce silinir; çıktı her alanda süzülür (HTML, bağlantı, numara, e-posta, kart; kısa bağlantı alan adları dahil).
- Sipariş notu ve yapay zekâ iş özeti artık ustaya ham telefon/e-posta/IBAN/bağlantı taşımaz (`redactContact`, sohbetle aynı politika).
- Ev hizmeti dışı istekler model çağrılmadan kapsam cevabıyla kapanır (kredi harcanmaz, uydurma riski yok).
