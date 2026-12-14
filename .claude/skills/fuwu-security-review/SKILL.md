---
name: fuwu-security-review
description: Yeni özellik veya migration sonrası FUWU güvenlik incelemesi (RLS, definer matrisi, aynı-köken, oran sınırı, gizli anahtar, pentest).
---
Kontrol listesi: (1) yeni tablo → RLS + açık politika; sunucuya kapalıysa `audit-advisor-db-checks.mjs` serverOnly listesine ekle. (2) yeni SECURITY DEFINER ve API'den çağrılabilir fonksiyon → `docs/security/security-definer-matrix.json` + gövdede `auth.uid()`/`current_user_is_admin()` + `set search_path=''`. (3) yeni route → `withCommerceApi`, oran sınırı, `pentest.mjs` ve `test-backend-http.mjs` listelerine oturumsuz beklenen kod. (4) para → `*_minor`, sunucuda hesap. (5) kişisel veri → analitik/bildirim/log'a girmez. (6) `npm run test:security`, pentest, DB zinciri çalıştır. Bulgu varsa testi gevşetme; kodu düzelt.
