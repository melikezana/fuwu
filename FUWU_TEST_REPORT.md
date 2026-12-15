# FUWU — Test Raporu (15 Aralık 2026, PR #48 `direktif-v3`)

PASS = çalıştırıldı ve geçti · FAIL · BLOCKED = ortam engeli · N/A. Çalıştırılmayan test PASS sayılmaz.

| Kapı | Sonuç | Sayı | Ortam |
|---|---|---|---|
| TypeScript | PASS | 1 | yerel + CI |
| ESLint | PASS | 1 | yerel + CI |
| Birim (vitest) | PASS | 494 | yerel + CI |
| Güvenlik (statik + bağımlılık) | PASS | 168 (+ npm audit prod 0) | yerel + CI |
| Mock akışları | PASS | 77 | yerel + CI |
| Entegrasyon (izole PostgreSQL) | PASS | 524 | yerel + CI |
| Migration zinciri (clean / upgrade / production-upgrade) | PASS | 110 migration, 75–76 DB kontrolü × 3 | yerel + CI |
| Production build | PASS | 1 | yerel + CI |
| Pentest (IDOR, CSRF, oran sınırı, sızıntı) | PASS | 81 | yerel (`next start`) |
| HTTP guard (anahtarsız build) | PASS | 24 | yerel |
| Kalite: yerleşim + konsol/hydration + CLS + bağlantı + WCAG 2.1 AA, 14 genişlik | PASS | 28 (Chromium yerel) · Chromium/Firefox/WebKit CI | yerel + CI `ui-quality` |
| Görsel regresyon (21 temel) | PASS (CI) · BLOCKED yerel | Chromium 1248 temelleri | CI |
| E2E müşteri/usta/admin (izole Supabase, seri + 2 işçi) | PASS (CI, son koşum) | 46 (yeni: rescue-flow) | CI `local-supabase-e2e` |
| Rol ekranları responsive/axe (320–2560) | PASS (CI) | 1 (çok ekran) — ilk koşumda admin kurucu paneli 430px taşması yakalandı ve düzeltildi | CI |
| gitleaks (tüm geçmiş) | PASS | 1 | CI |
| Yapay zekâ değerlendirme seti (`eval:assistant`) | BLOCKED | model anahtarı CI'da yok; kural tabanlı yedek test ediliyor | — |
| PageSpeed (canlı, mobil) | PASS | / ve /services: 100/100/100/100 (LCP 0.9 s, CLS ≤0.011) | pagespeed.web.dev |
| Gerçek kullanıcı metrikleri (CrUX) | N/A | trafik yok | — |
| Native mobil gerçek cihaz | BLOCKED | build için kurucu hesapları | — |
| Yük testi (100/1k) | PASS (yerel laboratuvar, DB yok) | 100 eşzamanlı: 126–174 istek/sn, p50 150–350 ms; 1.000 eşzamanlı tek süreçte doygun (`docs/LOAD_TEST.md`); Supabase yükü ölçülmedi | yerel |
| Sanal eşleştirme (rol bazlı tam tarama) | PASS (CI, izole Supabase) | `e2e/full-walkthrough.spec.ts`: sentetik müşteri + usta + admin; sipariş → mesajlaşma (numara maskeli) → bildirim listesi → tamamlanma → değerlendirme → usta yanıtı → herkese açık profil → admin; ardından 3 rol × 52 sayfa: 5xx yok, konsol/sayfa hatası yok, yatay taşma yok, h1 var | CI |

Negatif senaryo kapsamı (e2e/DB): çift tıklama idempotency, aynı slot eşzamanlı, usta iptali, AI anahtarsız yedek, fotoğraf yükleme hatası, konum izni ret (face-id/trust-flow), webhook tekrarı (mock), yetkisiz sipariş erişimi (pentest), oturum sonu (middleware testleri).
