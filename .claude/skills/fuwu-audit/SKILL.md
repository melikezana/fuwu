---
name: fuwu-audit
description: FUWU kod tabanının envanter + P0–P3 denetimi; docs/KNOWN_ISSUES.md güncellenir.
---
Envanter: sayfalar (`find src/app -name page.tsx`), API (`route.ts`), tablolar (migration'lardan), bağımlılık (`npm audit`). Canlı: securityheaders.com ve PageSpeed (tarayıcıyla). Sınıflandır P0 güvenlik/veri/lansman engeli, P1 akış bozuk, P2 performans/erişilebilirlik/dönüşüm, P3 ikincil. Önce P0/P1 kapat; çalışan kodu yeniden yazma. Sonuçları `docs/KNOWN_ISSUES.md`'ye tarih ve kanıtla yaz; kurucu engel listesini ayrı tut.
