# FUWU — Tam Sistem Denetimi (23 Aralık 2026)

Referans: main `ae1cdcb` + bu gece açılan PR'lar (#81 acil iş sayacı, #82 AI denetimi, #83 güven denetimi).
Durum etiketleri: **Production Ready** · **Partially Implemented** · **Mock/Demo Only** · **Broken** · **Missing** ·
**Not Verified**. Arayüzde düğme olması kanıt sayılmadı; kanıt = kod + izole ortamda koşan test + (varsa) canlı doğrulama.
Olgunluk puanı 100 üzerinden; gerekçesi satırda.

Yöntem: kod okuması (dosya/satır), izole Postgres'te migration zinciri + 84 veritabanı kontrolü (BOLA/RLS/definer
matrisi), 553 birim + 172 güvenlik + 77 sahte ortam + 560 entegrasyon testi, 23 uçtan uca senaryo (CI, izole Supabase,
seri + 2 işçi), 14 genişlik × Chromium/Firefox/WebKit arayüz kalitesi, 1.421 satırlık kural değerlendirmesi, 30
uzman senaryosu, canlı sitede el ile doğrulama. Ölçülmeyen her şey "Not Verified".

## Modül tablosu

| Modül | Durum | Puan | Kanıt | Problem / kalan |
|---|---|---|---|---|
| Kimlik: müşteri e-posta/telefon doğrulama, oturum | Production Ready | 85 | Supabase Auth PKCE; `commerce_orders` tetikleyicisi doğrulanmamış hesaba sipariş açtırmaz (trust-db-checks "Müşteri doğrulama kapısı") | Risk bazlı ek doğrulama yok (P2) |
| Kimlik: usta Face ID / passkey | Production Ready (sanal doğrulayıcı) · Not Verified (gerçek cihaz) | 82 | `src/services/trust/passkeys.ts` tek kullanımlık sınama, `requireUserVerification`, sayaç; `e2e/face-id-webauthn.spec.ts` gerçek WebAuthn imzası | iPhone Safari / Android Chrome / uygulama içi tarayıcı gerçek cihazda test edilmedi |
| Kimlik: e-posta yedek yolu | Partially Implemented → PR #83 ile Production Ready adayı | 78 | Eskiden genel giriş zamanı yetiyordu (`passkeys.ts` I-01); PR #83: sipariş + amaç + kullanıcıya bağlı niyet, tek kullanımlık | e2e `face-email-fallback.spec.ts` PR #83 CI'da |
| Usta doğrulama (belge, admin onayı, rozet) | Production Ready | 80 | `trust_attach_document`, belge geçerlilik/depo varlığı kontrolü, `provider_publication_reviews`; "verified-master" rozeti eski bayraktan türetilmez (unit `provider-quality.test.ts`) | Belge tarayıcısı yapılandırılmamışsa `scan_status='unavailable'` olarak kalır, "temiz" denmez (doğru); kategori bazlı zorunlu belge listesi hukuki dayanak bekliyor (KURUCU) |
| Canlı konum (iki taraflı) | Production Ready → PR #83 ile güçlendirildi | 80 | `trust_share_location` yalnızca taraflar/aktif sipariş; sipariş kapanınca tetikleyici siler; PR #83: ölçüm zamanı, eski ölçüm reddi, sıçrama işareti | Arka plan konum (iOS/Android) web'de OS kısıtlı: Not Verified; ETA gerçek trafik verisi yok → "yaklaşık" |
| Kapı kodu ve sipariş yaşam döngüsü | Production Ready | 90 | pgcrypto CSPRNG + rejection sampling, bcrypt, tek kullanımlık, 5 deneme + kilit, 2 dk yeniden üretim, 8 üretim sınırı, usta kimliğine bağlı, `for update` kilitleri (`20261210000200`), 48 olumsuz kontrol (direct-purchase-db-checks) | — |
| Uygulama içi mesajlaşma | Partially Implemented | 70 | Sunucu-only tablo, katılımcı kontrolü, 20/dk sınır, maskeleme (PR #83 sertleştirme), okundu bilgisi | Sayfalama "son 200" (cursor yok); gerçek zamanlı değil (yoklama); teslim durumu ve kötüye kullanım bildirimi yok (P2) |
| Telefon araması (Netgsm santral) | Not Verified | 40 | `services/commerce/calls.ts` linkup; "Ara" düğmesi yalnızca santral yapılandırılmışsa | Canlı arama testi yapılmadı (ücretli, kurucu onayı); çağrı yaşam döngüsü webhook'u yok (connecting/failed/unavailable dışında durum yok) |
| SMS (Netgsm) | Not Verified | 45 | `sms-hook` imza doğrulaması testli | Canlı gönderim ücretli, test edilmedi |
| Fuwi yapay zekâ — kural/güvenlik katmanı | Production Ready | 85 | docs/ai/AI_ENGINEERING_AUDIT_2026-12-23.md; acil kaçırma 0/11; enjeksiyon %98,2 | 3 uzman senaryosu açık FAIL |
| Fuwi — model katmanı (fotoğraf, serbest sohbet) | Not Verified (BLOCKED) | — | OpenAI kredi bitik, Anthropic 401 (`operations_health_checks`) | KURUCU: kredi + anahtar |
| Usta–müşteri eşleştirme ve arama | Production Ready | 80 | `assistant-match.ts` saat/puan/fiyat/yakınlık/tercih/bütçe/tanıdık usta; satışa kapalı usta satın alınabilir gösterilmez (katalog `offersForService`) | Vektör/hibrit arama şimdilik gereksiz (42 kayıt) |
| Ödeme (iyzico) | Mock/Demo Only (sandbox) — tasarım gereği | 60 | `payment_transactions.environment` check `= 'sandbox'`; pilot kapıda nakit/IBAN; mutabakat ve hak ediş tabloları var | Şirketleşme + sözleşme + iyzico onayı (KURUCU); 3D Secure canlı test yok |
| Sipariş durum makinesi | Production Ready | 88 | `commerce_transition_order` sunucu tarafı, rol kontrolü, cayma hakkı, uyuşmazlık; 23 e2e | — |
| Admin paneli | Production Ready | 78 | başvuru/belge inceleme, siparişler, mutabakat, sistem sağlığı, AI, güven sinyalleri; admin eylemleri `audit_logs` | Rol bazlı admin alt yetkileri tek seviye (P3) |
| Bildirimler (push/zil) | Partially Implemented | 65 | web push + zil; adminlere alarm | Push canlıda Not Verified; e-posta bildirimi yok |
| Güvenlik başlıkları, CSP | Production Ready | 85 | `securityHeaders.ts` nonce + strict-dynamic, frame yasağı (headers.test.ts) | — |
| RLS / BOLA | Production Ready | 88 | 119 definer fonksiyon matriste; BOLA taraması yabancı oturumla tüm API fonksiyonlarını yoklar; politikasız RLS tablosu yok | — |
| Bağımlılık güvenliği | Production Ready | 80 | npm audit: 0 kritik/yüksek; 2 orta (glob/minimatch, yalnızca derleme araçları); gitleaks + semgrep CI | Dependabot PR'ları bekliyor (P3) |
| Mobil / responsive / erişilebilirlik | Production Ready (tarayıcı) · Not Verified (gerçek cihaz) | 78 | 14 genişlik × 3 motor, WCAG 2.1 AA otomatik, persona denetimi | PWA manifest var; çevrim dışı deneyim sınırlı |
| Gözlemlenebilirlik | Partially Implemented → PR #82 | 70 | Sentry, yapılandırılmış log, `operations_health_checks`, PR #82 AI gecikme/hata | Yük testi yok (Not Verified) |
| Yedekleme / felaket kurtarma | Partially Implemented | 60 | Supabase günlük yedek (plan özelliği); her yayında git yedek dalı | Geri yükleme tatbikatı yapılmadı (Not Verified) |

## Ölçek tahmini (ölçülmemiş; gerekçeli varsayım)

| Kullanıcı | Beklenti | Dayanak |
|---|---|---|
| 100 | Sorunsuz | Vercel sunucusuz + Supabase Micro; tüm sorgular indeksli (FK indeks kuralı CI'da) |
| 1.000 | Sorunsuz | Fuwi önbelleği, saatlik AI bütçesi, oran sınırları |
| 10.000 | Veritabanı bağlantı havuzu ve Supabase compute yükseltmesi gerekir; konum yazımları 5 sn/kullanıcı → 2.000 yazım/sn tepe (presence tablosu upsert, 3 sn sunucu kısıtı) | Ölçülmedi |
| 100.000 | Realtime kanal ve coğrafi bölümleme mimarisi gerekir | Ölçülmedi |

Yük testi bu turda yapılmadı; "Not Verified".

## Öncelikli sorunlar

- **P0 (canlıyı engelleyen):** yok — pilot kapıda ödeme modeliyle çalışıyor. Model katmanı kredi olmadan "kural modu"nda; bu bir engel değil, kısıt.
- **P1:** OpenAI kredisi + Anthropic anahtarı (KURUCU); PR #81/#82/#83 birleştirme + 3 prod migration; uzman seti onayı; Netgsm canlı arama/SMS testi (kurucu onaylı, ücretli).
- **P2:** sohbet sayfalama/gerçek zamanlı/kötüye kullanım bildirimi; e-posta bildirimi; WhatsApp/telefon hattı; risk bazlı ek doğrulama (müşteri); geri yükleme tatbikatı; yük testi.
- **P3:** dependabot PR'ları; admin alt rolleri; pgvector hibrit arama (200+ kayıt); uluslararası para birimi.

Ayrıntılar: SECURITY_AUDIT.md, TRUST_AND_IDENTITY.md, AI_EVALUATION.md, TEST_RESULTS.md, PRODUCTION_READINESS.md,
RESEARCH_REFERENCES.md, REMAINING_BLOCKERS.md (aynı klasör).
