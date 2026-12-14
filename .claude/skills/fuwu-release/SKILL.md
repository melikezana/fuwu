---
name: fuwu-release
description: FUWU PR → CI → prod migration → main birleştirme → canlı doğrulama → yedek dalı akışı. Kurucu onayı alındıktan sonra kullan.
---
Önkoşul: kurucunun açık onayı (main birleştirme, deploy, prod DB).
1. Dalı pushla, PR aç (`gh api repos/melikezana/fuwu/pulls`). Zorunlu işler: backend-quality, local-supabase-e2e, ui-quality (+ secret-scan). Kırmızıysa nedenini bul; dalgalanan e2e'de kökü düzelt (bkz. `submitProviderApplication` örneği).
2. Yeni migration varsa Supabase `apply_migration` (kurucuya onay kutusu çıkabileceğini söyle), ardından `schema_migrations.version` dosya adıyla eşitle ve gerekli `app_settings` değerlerini ekle.
3. `gh api -X PUT .../pulls/N/merge -f merge_method=merge -f sha=<tam sha>`.
4. Vercel durumu success olunca canlıda değişikliği tarayıcıyla doğrula.
5. Yedek: `git push origin origin/main:refs/heads/yedek-YYYY-MM-DD-<ad>` ve mobil için `mobil-yedek-...`. Üzerine yazma, zorla push yok.
6. `FUWU_PROGRESS.md` güncelle; kurucuya kısa Türkçe rapor.
