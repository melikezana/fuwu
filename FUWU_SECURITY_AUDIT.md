# FUWU — Güvenlik Denetimi (OWASP Top 10 / ASVS / API Top 10)

Tarih: 21 Aralık 2026. Kapsam: web (Next.js 16 / Vercel), Supabase (Postgres 17, Auth, Storage, Realtime), Expo uygulaması, yapay zekâ ağ geçidi. Yalnızca izole ortam ve canlı sitenin herkese açık yüzeyinde zarar vermeyen testler. Ayrıntılı tarihçe: `FUWU_SECURITY_REPORT.md`, `docs/SECURITY.md`.

## Bulgular (önem derecesine göre)

| Önem | Bulgu | Durum | Düzeltme / kanıt |
|---|---|---|---|
| CRITICAL | `vite` 6.4.5 geliştirme sunucusu RCE (GHSA-p4f5-76q4-ffq7), yalnızca geliştirme bağımlılığı | KAPALI | 6.4.6; `npm audit` kritik 0 (CI backend-quality) |
| HIGH | Passkey açılmayan telefonda usta hiç yola çıkamıyordu (hizmet reddi riski, güvenlik atlatması değil) | KAPALI | E-posta koduyla taze yeniden giriş = cihaz onayı; sunucu `last_sign_in_at ≤ 3 dk` doğrular; tek kullanımlık; audit `trust.face.depart.email`; DB + e2e |
| HIGH | Askıya alma mekanizması yoktu (kötüye kullanan hesap durdurulamıyordu) | KAPALI | DB tetikleyicileri (sipariş/durum/mesaj/yorum/başvuru), yayından düşürme, admin RPC + arayüz, audit; DB + e2e |
| MEDIUM | Sipariş notu ve yapay zekâ iş özeti ustaya ham telefon/e-posta/IBAN taşıyabiliyordu (platform dışı iletişim, komisyon atlama) | KAPALI | `redactContact` (sohbetle aynı politika), kısa bağlantı alan adları süzülür; birim + güvenlik testi |
| MEDIUM | Fiyatsız AI modeli maliyete 0 $ sayılıyordu (yanıltıcı finans) | KAPALI | `unpriced_calls` ayrı raporlanır; DB testi |
| MEDIUM | GitHub Action'lar sürüm etiketiyle (değiştirilebilir) çağrılıyordu | KAPALI | Tam commit SHA sabitleme (16 referans), Dependabot cooldown |
| LOW | Test harness CORS başlığı istek başlığını yansıtıyordu (yalnızca yerel) | KAPALI | Sabit değer |
| LOW | `home_maintenance_reminders` üretimde varsayılan ayrıcalıkla insert açık kalabilirdi (RLS yine engelliyordu) | KAPALI | Açık `revoke`; DB testi |
| INFO | OWASP ZAP koşulamadı (ağ kısıtı) | AÇIK | Pentest betiği + Semgrep + gitleaks ile karşılandı; ZAP kurucu ortamında koşulabilir |

Açık CRITICAL/HIGH: **0**.

## Kontrol listesi

| Alan | Sonuç | Kanıt |
|---|---|---|
| SQL Injection | PASS | Yalnızca parametreli RPC/PostgREST; Semgrep p/owasp-top-ten 0; `pentest.mjs` enjeksiyon yükleri 4xx |
| XSS | PASS | React kaçışı; `dangerouslySetInnerHTML` yalnızca `safeJsonLd` (birim test); CSP; çıktı süzme |
| CSRF | PASS | Aynı-köken zorunlu (`assertSameOrigin`), pentest 10+ uç |
| SSRF | PASS | Kullanıcı URL'si sunucuda çekilmez; webhook/cron yalnızca sabit uçlara `net.http_post` |
| IDOR / Broken Access Control | PASS | RLS + definer matrisi (115 fonksiyon), A↔B izolasyonu DB testi, pentest başkasının siparişi 403/404 |
| Broken Authentication | PASS | Supabase Auth (şifresiz: e-posta bağlantı/kod, Google), PKCE; oturum HttpOnly çerez; yeniden kimlik (Face ID / e-posta kodu) |
| Privilege Escalation | PASS | `current_user_is_admin()` sunucu+DB; rol değişimi yalnızca admin RPC; admin askıya alınamaz |
| Session Hijacking | PASS | HttpOnly/Secure/SameSite çerez; HSTS; oturum süresi Supabase varsayılan |
| Mass Assignment | PASS | Beyaz liste gövde doğrulama (`validations/*`), RPC parametreleri sabit |
| Açık API uçları | PASS | Her `route.ts` oturum/yetki; `public-api.test` |
| Rate limiting / brute force | PASS | `commerceRateLimit` (IP+kullanıcı), kapı kodu 5 deneme kilidi, OTP Supabase limitleri |
| Dosya yükleme | PASS | Storage politikaları, MIME/boyut sınırı, `storage-documents` e2e |
| Path traversal | PASS | Dosya yolları sunucuda üretilir; kullanıcı yolu yok |
| Open redirect | PASS | `next` parametresi yalnızca site içi (`pentest`), SW yolları beyaz liste |
| CORS | PASS | API'de CORS başlığı yok (aynı köken) |
| JWT / token süresi | PASS | Supabase imzalı JWT, sunucu doğrular; süre dolunca yenileme |
| Cookie güvenliği | PASS | `headers.test` |
| OAuth callback | PASS | PKCE `exchangeCodeForSession`, hata → `/login?error=` |
| Webhook doğrulaması | PASS | iyzico imza (`x-iyz-signature-v3`), tekrar işlenmez (`payment.test`) |
| Hassas veri sızıntısı | PASS | Hata gövdeleri beyaz liste kod; Sentry `beforeSend` PII siler; loglarda anahtar yok |
| Env güvenliği | PASS | Service role yalnızca sunucu (`audit-advisor`); gitleaks |
| Bağımlılık açıkları | PASS | `npm audit` kritik 0; Dependabot |
| Source map / debug | PASS | Üretimde kaynak haritası kapalı, debug çıktısı yok (`check:build`) |
| Cache sızıntısı | PASS | Kişisel sayfalar `no-store`; `commerceApi` yanıtları önbelleklenmez |

## Yapay zekâ sınırı
Model yalnızca şemaya uyan JSON üretir; veritabanı/dosya/ağ aracı yoktur (regresyon testi). Kullanıcı verisi etiketli veri olarak gider, kimlik/kart bilgisi silinir, çıktı süzülür, bütçe ve devre kesici vardır. Tehlikeli arızalarda (gaz/elektrik) kesin teşhis ve riskli talimat verilmez (`ai-guardrails`).
