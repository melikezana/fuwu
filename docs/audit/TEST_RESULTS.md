# FUWU — Test Sonuçları (23 Aralık 2026)

| Paket | Kapsam | Sonuç | Nerede |
|---|---|---|---|
| typecheck, lint | tüm kod | PASS | yerel + CI backend-quality |
| unit (553) | iş kuralları, Fuwi kural katmanı, eşleştirme, risk sinyalleri, yorum analizi, acil iş sayacı | PASS | `npm run test:unit` |
| security (172 + 7 denetim) | API sınırları, CSRF, başlıklar, guardrails, passkey, SMS kancası, AI denetim gerilemeleri | PASS | `npm run test:security` |
| mock (77) | sahte ortam akışları | PASS | `npm run test:mock` |
| integration (560) | katalog, sipariş, mağaza | PASS | `npm run test:integration` |
| migration zinciri (121) + DB kontrolleri (84) | RLS, BOLA, definer matrisi, FK indeks, kapı kodu, konum zamanı, maskeleme, niyet, gecikme | PASS | `node scripts/test-backend-migrations.mjs` |
| ai:eval (1.421 satır) | kategori, kritik, kapsam dışı, enjeksiyon, KB, şema | PASS (kapılar) | `npm run ai:eval` |
| uzman seti (30) | acil kaçırma kapısı 0 | PASS kapı · 3 kapı dışı FAIL raporlandı | `docs/ai/AI_EXPERT_EVAL_REPORT.md` |
| e2e (23 senaryo, seri + 2 işçi) | tam yaşam döngüsü, Face ID (sanal WebAuthn), e-posta yedek yolu, konum, kapı kodu, ek iş, persona taraması | PASS (PR #77–#82); PR #83 CI'da | GitHub Actions local-supabase-e2e |
| ui-quality (14 genişlik × Chromium/Firefox/WebKit) | yerleşim, konsol/hidrasyon, CLS, kırık bağlantı, WCAG 2.1 AA, görsel regresyon | PASS | GitHub Actions ui-quality |
| gitleaks, semgrep | gizli anahtar, statik güvenlik | PASS | CI |
| npm audit | bağımlılık açıkları | 0 kritik/yüksek, 2 orta (derleme araçları) | yerel |
| yük testi | — | NOT TESTED | — |
| gerçek cihaz (iPhone/Android) | Face ID, konum, PWA | NOT TESTED | — |
| canlı model (OpenAI/Anthropic) | fotoğraf, serbest sohbet | BLOCKED (kredi/anahtar) | — |
| Netgsm canlı arama/SMS | — | BLOCKED (ücretli, kurucu onayı) | — |

Aralıklı başarısızlık kök nedeni (23 Aralık 19:38 UTC, 2 işçi, `provider-control.spec.ts:84`): giriş yardımcısı
mağaza sayfasına gittikten sonra testin ikinci `page.goto` çağrısı ilk yükleme bitmeden başlıyor; onay kutusu
"scheduled navigation" sırasında tıklanıyor ve kontrollü React girdisi durum değiştirmiyor. Düzeltme: çift gezinti
kaldırıldı, ağ sakinliği ve kartın görünürlüğü beklenir (PR #83). Test gevşetilmedi, atlanmadı.
