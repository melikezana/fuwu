---
name: fuwu-ui-review
description: Yeni sayfa/ekran için FUWU UI incelemesi: responsive 320–2560, tasarım belirteçleri, erişilebilirlik, kalite suitine kayıt.
---
1. Yalnızca mevcut renk belirteçleri ve `src/components/ui`; rastgele piksel/`!important` yok. 2. Herkese açık sayfa → `tests/quality/routes.ts`; oturumlu ekran → `e2e/responsive-accessibility.spec.ts`. 3. Yerelde Chromium kalite suiti; CI'da Firefox/WebKit. 4. Sabit alt gezinme, dokunma hedefi ≥44px, odak, kontrast, `aria-live` durumlar. 5. Yeni görsel temel gerekiyorsa `gorsel-temel/<ad>` dalına push et, CI üretir, incele, fast-forward.
