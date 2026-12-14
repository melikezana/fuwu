---
name: fuwu-test-all
description: FUWU'nun tüm kalite kapılarını yerelde sırayla çalıştırır ve PASS/FAIL/BLOCKED raporu üretir. Her PR öncesi ve kritik değişiklikten sonra kullan.
---
Sırayla çalıştır; biri kırılırsa düzelt, testi silme/atlama:
1. `npx tsc --noEmit -p .` ve `npm run -s check:lint`
2. `npm run -s test:unit`, `test:security`, `test:mock`
3. `TEST_POSTGRES_BIN=<pg bin> npm run -s test:integration`
4. `TEST_POSTGRES_BIN=<pg bin> node scripts/test-backend-migrations.mjs` ayrıca `--upgrade` ve `--production-upgrade`
5. `npm run -s check:build`; sonra `npx next start -p 3123` ile `PENTEST_TARGET=http://localhost:3123 node scripts/security/pentest.mjs` ve `node scripts/run-check.mjs http`
6. `PW_CHROMIUM_EXECUTABLE=<chrome> npx playwright test -c playwright.quality.config.ts --project=chromium` (görsel temel CI Chromium sürümüne aittir; yerel görsel farkı BLOCKED say, CI'ya bırak)
7. Sonunda `git checkout -- artifacts/ AGENTS.md`.
Raporda her kapı için sayıyı yaz; çalıştırılmayan PASS sayılmaz.
