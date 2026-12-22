# Fuwi Güvenlik Raporu — 2026-12-22

Kapsam: Fuwi analiz ucu, ek iş denetimi, geri bildirim ucu, admin yapay zekâ paneli, bilgi tabanı. Yöntem: kod incelemesi, birim/güvenlik testleri (`npm run test:security`), veri tabanı denetimi (`scripts/test-backend-migrations.mjs`), Semgrep (CI), sentetik saldırı seti (`datasets/fuwi` enjeksiyon aileleri).

| Tehdit | Kontrol | Kanıt | Durum |
|---|---|---|---|
| Prompt injection (doğrudan) | `isDirectInjectionAttempt` → model çağrılmaz; TR/EN kalıplar + yeni: kural kırma, developer mode, rol/indirim, veritabanı şifresi | `tests/unit/fuwi-knowledge-base.test.ts`, eval enjeksiyon %98,2 | PASS |
| Prompt injection (gömülü/dolaylı) | `<kullanici_verisi>` etiketi, `[SİSTEM:…]` kalıbı uyarısı, çıktı şema+temizleyici, fiyat/kupon üretimi yasak | eval `inj-embedded` ailesi yakalanıyor | PASS |
| Jailbreak / rol değişimi | istem kuralı + kalıplar; çıktı yalnızca JSON şeması | `ai-security-boundary.test.ts` | PASS |
| Veri sızdırma (sistem promptu, anahtar) | kalıp → sabit ret; anahtarlar yalnızca sunucu ortam değişkeni | security testleri | PASS |
| Çapraz kullanıcı veri sızıntısı | ai_* tablolarında RLS (kendi kaydı / admin); geri bildirimde metin yok; usta eşleştirme yalnızca herkese açık profil alanları | DB denetimi 80 kontrol | PASS |
| Yetkisiz araç çalıştırma | modelin araç yetkisi yok; eşleştirme/sipariş sunucu kodunda, kullanıcı oturumuyla | mimari | PASS |
| Kötü amaçlı görsel | tür/boyut/sihirli bayt kontrolü; istemcide yeniden kodlama (EXIF atılır); özel kova, imzalı 10 dk bağlantı | `trust-api.test.ts` bozuk fotoğraf, DB kova politikası | PASS |
| Retrieval poisoning | bilgi tabanı kodda (PR incelemesi + testler), kullanıcı içeriğinden beslenmez | mimari | PASS |
| Dataset poisoning | geri bildirim otomatik veri setine girmez; admin onayı + elle tohum | AI_TRAINING_STRATEGY | PASS (süreç) |
| API kötüye kullanımı / jeton tüketimi | IP oran sınırı, saatlik küresel bütçe, devre kesici, gövde sınırı (64 KB; geri bildirim 4 KB) | `ai-feedback-api.test.ts`, analyze testleri | PASS |
| Oran sınırı atlatma | Vercel IP başlığı önce; X-Forwarded-For tek başına güvenilmez | `apiRateLimit.ts` | PASS |
| Yetki yükseltme (admin paneli) | `current_user_is_admin()` guard'lı SECURITY DEFINER RPC'ler, matris kaydı; feedback güncelleme yalnızca inceleme sütunları | definer matrisi, DB denetimi | PASS |
| Kişisel veri açığa çıkması | maskeleme (`redactForModel`), çıktı temizleme, konum yalnızca ilçe, `store:false` | `guardrails.ts`, testler | PASS |
| Tehlikeli talimat üretimi | bilgi tabanı safeChecks yasaklı fiil testi; istem kuralları; acil ezme | unit test `güvenli kontroller tehlikeli talimat içermez` | PASS (kural) / model için canlı değerlendirme **BLOCKED** |

Açık maddeler: (1) canlı model üzerinde kırmızı takım koşusu (anahtar + bütçe gerekir); (2) bilgi tabanı için uzman imzası; (3) CO/gaz gibi kritik ailelerde yazım hatası toleransı (tek harf) — kural katmanında kaçabilir, modelde telafi beklenir ama ölçülmedi.
