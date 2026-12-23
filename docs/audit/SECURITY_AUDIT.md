# FUWU — Güvenlik Denetimi (23 Aralık 2026)

Referans: OWASP ASVS 4.0 / API Security Top 10 / MASVS (web-PWA yüzeyi), NIST SP 800-63-4 (kimlik güvence seviyeleri).
Tüm testler izole ortamda (yerel Postgres migration zinciri, anahtarsız build, CI izole Supabase). Canlı üretimde
yalnızca okuma ve el ile doğrulama yapıldı.

| Kontrol | Durum | Kanıt (dosya / test) | Not |
|---|---|---|---|
| SQL enjeksiyonu | PASS | Tüm veri erişimi parametreli RPC/PostgREST; dinamik SQL yalnızca `format(%I)` ile uzantı adı (`20261030204829:8-9`) | — |
| XSS | PASS | React kaçışı; CSP nonce + strict-dynamic (`src/lib/security/securityHeaders.ts`, `tests/security/headers.test.ts:4`) | Model çıktısı `scrubAssistantText` ile temizlenir (`ai-guardrails.test.ts:33-45`) |
| CSRF | PASS | `assertSameOrigin` tüm commerce API'lerinde (`src/lib/commerce/api.ts:119`), webhook istisnası gövde sınırıyla (`tests/security/api.test.ts:6`) | — |
| SSRF | PASS | Sunucu dışa yalnızca sabit sağlayıcı alan adlarına çıkar (OpenAI, Anthropic, Netgsm, Supabase); kullanıcı URL'si fetch edilmez | — |
| IDOR / BOLA | PASS | `scripts/bola-db-checks.mjs`: yabancı oturum tüm API-çağrılabilir definer fonksiyonlarını kurbanın kimliğiyle yoklar; 119 fonksiyon matriste (`docs/security/security-definer-matrix.json`) | Yeni fonksiyonlar matrise girmeden CI geçmez |
| Broken access control / RLS | PASS | Politikasız RLS tablosu yok (audit-advisor-db-checks §2); sunucu-only tablolar restrictive `using(false)`; sipariş/mesaj/konum/belge yalnızca taraflar | — |
| Yetki yükseltme | PASS | Admin RPC'leri gövdede `current_user_is_admin()`; ekip üyesi yalnızca atanmış sipariş (`crew-db-checks`) | — |
| Kimlik doğrulama atlatma | PASS | Supabase PKCE; passkey sınaması tek kullanımlık + `requireUserVerification` (`passkeys.ts:156,236`); e-posta yedek yolu PR #83 ile amaca bağlı | — |
| Oturum ele geçirme | PARTIAL | HttpOnly çerezler, çıkışta Supabase parça temizliği (`headers.test.ts:23`) | Cihaz/oturum listesi ve uzaktan sonlandırma yok (P2) |
| Replay | PASS | WebAuthn challenge `used_at`, kapı kodu `consumed_at`, imza sayaçları; idempotency key siparişte | — |
| Yarış durumu | PASS | `for update` satır kilitleri (`issue_door_code`, `commerce_transition_order`); tek bekleyen ek iş kısıtı (`scope_one_proposal`) | — |
| Oran sınırı | PASS | `commerceRateLimit` (Redis/DB), RPC içi sayaçlar (mesaj 20/dk, arama 3/10dk, kod 5 deneme) | — |
| Dosya yükleme | PASS | Belge: özel kova, tip/boyut/sha256, tarayıcı durumu "unavailable" asla "clean" sayılmaz; ek iş fotoğrafı magic-byte + 3 MB; Fuwi fotoğrafı saklanmaz, EXIF soyulur (PR #82) | — |
| Gizli anahtar yönetimi | PASS | gitleaks CI; service role yalnızca sunucu; `hardening.test.ts:55` X-Powered-By kapalı | Netgsm şifresi sorgu dizesinde (sağlayıcı API gereği, HTTPS) — log'a yazılmıyor; sağlayıcıdan header tabanlı kimlik istenmeli (P3) |
| Güvenlik başlıkları | PASS | CSP, frame-ancestors none, Permissions-Policy (konum/mikrofon yalnızca kendi sayfaları) | — |
| Bağımlılık açıkları | PASS | npm audit 0 kritik/yüksek, 2 orta (glob/minimatch; derleme araçları); semgrep CI | Dependabot PR'ları (P3) |
| Şifreleme | PASS | TLS (Vercel/Supabase), bcrypt kapı kodu, hash referanslı fotoğraf | Mesaj gövdeleri veritabanında düz metin (RLS ile korunur); uçtan uca şifreleme kapsam dışı |
| Denetim kaydı | PASS | `audit_logs`: admin kararları, belge inceleme, Face ID/e-posta onayı (intent id ile), ek iş | — |
| Depo kova politikaları | PASS | Özel kovalar, istemci politikası yok, imzalı URL 600 sn (trust-db-checks 3 depo kontrolü) | — |
| Gerçek zamanlı yetkilendirme | N/A | Supabase Realtime kullanılmıyor (yoklama); kanal yetkilendirmesi gerekmiyor | Realtime'a geçilirse `realtime.messages` RLS politikası zorunlu (P2 tasarım notu) |

## Rol bazlı negatif testler (izole)

| Senaryo | Sonuç |
|---|---|
| Anonim: sipariş, mesaj, konum, belge, risk sinyali RPC'leri | permission denied / forbidden (84 DB kontrolü) |
| Müşteri → başka müşterinin siparişi/mesajı/konumu | transition_forbidden (direct-purchase, trust-db-checks) |
| Usta → başka ustanın mağazası/takvimi | 403 (`e2e/provider-control.spec.ts`) |
| Ekip üyesi → atanmamış sipariş | forbidden (crew-db-checks) |
| Admin RPC'leri müşteri/anon ile | forbidden (ai_feedback, trust_signals, latency summary) |
| Yanlış kapı kodu ×5 | kilit; doğru kod kilitliyken reddedilir |
| Eski/gelecek zamanlı konum | stale_location / invalid_selection (PR #83) |

## Açık riskler

1. Gerçek cihaz güvenlik davranışı (iOS Safari WebAuthn, Android Chrome, uygulama içi tarayıcı) — NOT TESTED.
2. Netgsm arama/SMS yaşam döngüsü ve webhook imzası canlıda doğrulanmadı — BLOCKED (ücretli, kurucu onayı).
3. Oturum yönetimi: cihaz listesi/uzaktan çıkış yok — P2.
4. Mesajlar düz metin; KVKK saklama süresi politikası (sohbet, konum geçmişi silinir, mesaj kalır) yazılı değil — P2 (hukuki metin).
