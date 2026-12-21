# FUWU — Production Readiness (Release Gate)

Tarih: 21 Aralık 2026 · Dal: `release-hardening` (PR #70) · Karar yetkisi: kurucu (main'e birleştirme ve canlıya alma onayla yapılır).

**Nihai karar: READY FOR CONTROLLED PILOT** (web, Kozyatağı, kapıda ödeme). Mağaza uygulaması ve canlı kart tahsilatı bu karara dahil değildir (aşağıda engeller).

Puanlar kanıta dayalıdır: yalnızca CI'da ya da ölçümle doğrulanan şeyler sayılır. "Kod var" tek başına puan değildir. Kanıt sütunundaki dosyalar depodadır; CI koşuları `melikezana/fuwu` Actions geçmişindedir.

## Modül puanları (100 üzerinden)

| # | Modül | Puan | Durum | Kanıt | Eksik / neden tam değil |
|---|---|---|---|---|---|
| 1 | Müşteri paneli | 92 | DOĞRULANDI | e2e: `full-walkthrough` (sipariş → sohbet → bildirim → değerlendirme → Evim; 18 müşteri sayfası taranır), `auth.spec` (e-posta bağlantısı + 6 haneli kod), `request-flow`, `commerce.spec`, `responsive-accessibility` (14 genişlik); ekran görüntüleri `sanal-kutu-1/2/3` | Google OAuth gerçek sağlayıcıda otomatik test edilemez (manuel kanıt yok); şifre yok (şifresiz giriş), e-posta doğrulama = bağlantı/kod |
| 2 | Usta paneli | 90 | DOĞRULANDI | e2e: `fuwi-usta-onboarding` (Usta Ol → giriş → Fuwi başvuru → belge kartı → admin listesi → kurucu bildirimi), `provider-application`, `storage-documents`, `trust-flow` (yola çıkış, Face ID, kapı kodu, konum, tamamlama), `face-email-fallback`, `crew` DB; 13 usta sayfası taranır | Kazanç ekranı canlı veride henüz boş (sipariş yok); SMS doğrulama Netgsm'siz "ekip arar" modunda |
| 3 | Admin paneli | 90 | DOĞRULANDI | 21 admin sayfası taranır (5xx/konsol/taşma yok); `suspension.spec` (askıya al/kaldır arayüzden); `admin-*` DB kontrolleri (admin guard, audit); kurucu paneli + sabah özeti üretimde çalıştı (16 Aralık 09:00) | Finansal raporlar gerçek para akışı olmadığı için sıfır veriyle doğrulandı |
| 4 | Uçtan uca sipariş sistemi | 93 | DOĞRULANDI | İki ayrı oturum: `full-walkthrough`, `trust-flow`, `rescue-flow`; DB: `direct-purchase-db-checks` (aynı saat ikinci satış `slot_unavailable`, idempotency, fiyat sunucuda, komisyon tam kuruş, yanlış kod 5 deneme kilidi, yetkisiz durum değişikliği, usta/müşteri iptali, iade bekleme), `test-direct-commerce-db` (tamamlanmadan yorum yok, aynı siparişe tek yorum) | Kategori başına tekrar (tesisat/temizlik/…) tek sentetik katalogla temsil edilir; gerçek kategori verisiyle fark yoktur (aynı RPC) |
| 5 | Siber güvenlik | 93 | DOĞRULANDI | Pentest 85 kontrol (CSRF/aynı-köken, IDOR, oran sınırı, açık yönlendirme, başlıklar), `tests/security` 167, Semgrep (OWASP/JS/TS/secrets) 0, gitleaks temiz, `npm audit` kritik 0 (vite 6.4.6), securityheaders.com A+ (14 Aralık), CSP var, kaynak haritası üretimde kapalı | OWASP ZAP koşulmadı (ağ kısıtı); SSRF yüzeyi yok (kullanıcı URL'si sunucuda çekilmiyor), yine de belgelendi |
| 6 | Supabase ve veri güvenliği | 95 | DOĞRULANDI | 115 migration × 3 mod (temiz kurulum, dolu yükseltme, üretim defteri), 79 DB kontrolü: RLS (A↔B müşteri/usta izolasyonu, anon), SECURITY DEFINER matrisi (115 fonksiyon), yabancı anahtar indeksleri, storage politikaları (`storage-documents`), askı tetikleyicileri; service role istemciye girmez (`audit-advisor`) | Realtime: yalnızca `notifications` yayında, RLS ile; ayrı sızıntı testi yazılmadı (RLS DB testinde) |
| 7 | Ödeme ve komisyon | 85 | DOĞRULANDI (sandbox) | Fiyat/komisyon/ücret sunucuda tam kuruş; `payment.test` 8 (webhook imzası, tekrar webhook, başarısız ödeme), DB: fiyat anlık görüntüsü değiştirilemez, iade > ödeme engeli; iyzico sandbox korunur; canlı tahsilat kapalı (kapıda nakit/IBAN) | **Canlı ödeme = release blocker (şirketleşme + iyzico canlı hesap)**. Komisyon tahsili kapıda ödemede ustanın beyanına bağlı |
| 8 | Yapay zekâ | 92 | DOĞRULANDI | Model yalnızca şemaya uyan JSON üretir, aracı yok (`ai-security-boundary.test`); enjeksiyon/çıktı süzme (`ai-guardrails`, `guardrails`), kapsam dışı istek modelsiz cevap, acil durum (gaz/elektrik) kesin teşhis vermez, devre kesici + bütçe + oran sınırı, model yoksa kural tabanlı yedek, maliyet ölçümü (`ai_usage`) | Gerçek modelle görsel senaryoları (tesisat/elektrik/boya fotoğrafı) yalnızca anahtar varken ölçülür; CI anahtarsız (mock) — PASS değil, N/A |
| 9 | iOS / Android / PWA | 45 | KISMEN | PWA: manifest, SW v7 (sürümlü önbellek, eski önbellek temizliği), bildirime dokununca yönlendirme, ikonlar; Expo uygulaması: tsc/lint, bildirim yönlendirme düzeltmesi, mağaza belgeleri | **Gerçek cihaz/EAS build yok → BLOCKED**; kamera/konum/bildirim izinleri, geri tuşu, arka plan davranışı cihazda doğrulanmadı |
| 10 | UI/UX ve responsive | 90 | DOĞRULANDI | Kalite suiti: 14 genişlik (320–2560) × Chromium/Firefox/WebKit, axe WCAG 2.1 AA, CLS, kırık bağlantı/görsel, görsel regresyon; rol ekranları e2e'de 320–1440; 3 düzeltme CI'da yakalandı (430 px panel, 768 px Evim, Face ID kartı) | Klavye açılınca form davranışı ve safe-area yalnızca gerçek cihazda görülür (BLOCKED) |
| 11 | Performans | 85 | ÖLÇÜLDÜ | PageSpeed mobil `/` ve `/services`: 100/100/100/100, LCP 0,9 s, CLS ≤0,011 (15 Aralık); yük: 100 eşzamanlı 126–174 istek/sn (yerel, DB'siz; `docs/LOAD_TEST.md`); N+1 düzeltmesi (Evim) | INP alan verisi yok (CrUX yok); 500/1000 kullanıcı yalnızca tek süreçte doyma gözlemi; gerçek Supabase'e yük uygulanmadı (izinsiz yük kuralı) |
| 12 | Vercel ve CI/CD | 92 | DOĞRULANDI | Zorunlu kapılar: backend-quality, local-supabase-e2e (seri + 2 işçi), ui-quality + gitleaks + Semgrep; action'lar commit SHA'ya sabit; Dependabot (cooldown 7 gün); Sentry PII süzme (`beforeSend` user/request/breadcrumb siliniyor, traces 0); yedek dalları her yayında; preview deployment her PR'da | Rollback = önceki yedek dalını main'e almak (belgeli, otomatik değil); health check uç noktası `/api/health` var |

**Ağırlıksız ortalama: 86,8.** Mobil (45) dışarıda bırakılırsa web ürünü ortalaması **90,6**.

## Release gate kontrolü

| Koşul | Durum |
|---|---|
| Kritik kullanıcı akışları | PASS (e2e 50, seri + paralel) |
| Müşteri ↔ usta sipariş akışı | PASS (`full-walkthrough`, `trust-flow`) |
| Yetkisiz erişim testleri | PASS (pentest, RLS, definer matrisi, askı) |
| Kritik/yüksek güvenlik açığı | PASS (0 açık; vite kritik yaması uygulandı) |
| Ödeme sandbox | PASS; canlı tahsilat BLOCKED (şirket) |
| Veritabanı politikaları | PASS (79 kontrol × 3 mod) |
| Production build | PASS |
| Mobil uyumluluk | Web PASS; native BLOCKED (cihaz/build yok) |
| Kritik runtime hatası | Yok (rol taraması: 0 konsol/sayfa hatası, 0 API 5xx) |
| Rollback planı | VAR (`docs/DEPLOYMENT.md`, yedek dalları) |
| Hukuki/ticari engeller | BELİRLENDİ (aşağıda) |

## Yayın öncesi kalan engeller (kurucu)
1. **Şirketleşme + iyzico canlı hesap** → canlı kart tahsilatı. (Pilot kapıda ödemeyle çalışır.)
2. **Apple/Google geliştirici hesapları + EAS build + gerçek cihaz testi** → mağaza.
3. **Netgsm anahtarı** → SMS OTP ve numarasız arama. (Yoksa e-posta kodu ve mesajlaşma çalışır.)
4. **Supabase: Leaked password protection** (1 tık) ve **Search Console** doğrulaması.
5. **Hukuki metinler**: KVKK, gizlilik, kullanım şartları, mesafeli hizmet metni sitede; **şirket unvanı/vergi no** alanları boş (uydurulmadı) — şirket kurulunca girilir.
6. **Arz**: 5 bekleyen usta başvurusu onay bekliyor; yayında 4 usta. Pilot için ilk 5 onaylı usta şart.

## Test sayımı (bu dal, 21 Aralık)
- Birim 511 · güvenlik 167 · mock 77 · entegrasyon 536 · DB kontrolü 79 × 3 mod · pentest 85 · HTTP 27 · kalite (yerel) 24 + CI 3 tarayıcı · e2e 50 (seri) + 50 (2 işçi) → **başarısız 0**.
- Gerçekleştirilemeyen: gerçek cihaz testleri, EAS build, Google OAuth canlı sağlayıcı, gerçek modelle görsel teşhis (anahtar CI'da yok), OWASP ZAP, gerçek Supabase'e yük.

## Değişen dosyalar (release-hardening)
`supabase/migrations/20261221000100_account_suspension.sql`, `src/services/admin/users.ts`, `src/app/admin/users/[id]/{page,actions}.tsx`, `src/components/admin/SuspendUserForm.tsx`, `src/components/trust/SuspensionNotice.tsx`, `src/components/commerce/CustomerHub.tsx`, `src/app/provider-dashboard/page.tsx`, `src/lib/commerce/api.ts`, `src/services/auth/server.ts`, `src/types/auth/index.ts`, `scripts/direct-purchase-db-checks.mjs`, `e2e/suspension.spec.ts`, `docs/security/security-definer-matrix.json`, bu rapor dosyaları.

## Kanıt ve ekran görüntüleri
- Sanal kutu (sentetik usta/müşteri/admin, izole Supabase): 13 telefon ekranı CI günlüğüne yazılır (`e2e/snap.ts`, `E2E_SNAPS=1`), 18 Aralık koşusu kurucuya iletildi.
- Preview deployment: PR #70 Vercel yorumu (her PR'da otomatik).
