# FUWU — Yayına Alma

1. Dal aç → PR → CI zorunlu işler (backend-quality, local-supabase-e2e, ui-quality) + secret-scan yeşil.
2. Prod DB migration gerekiyorsa: `apply_migration` (kurucu onayı; Supabase onay kutusu çıkabilir) → `schema_migrations` sürümü dosya adıyla eşitlenir → `test-backend-migrations.mjs --production-upgrade` zincirle uyumu doğrular.
3. `main`'e birleştirme (kurucu onayı) → Vercel otomatik canlı → canlı doğrulama (tarayıcı).
4. Yedek: `yedek-YYYY-MM-DD-<ad>` (site) ve `mobil-yedek-YYYY-MM-DD-<ad>` (uygulama) dalları; üzerine yazılmaz, zorla push yok.
5. Geri alma: Vercel'de önceki dağıtımı öne al; DB için ileri düzeltme migration'ı (geri alma migration'ı yazılmaz, veri silinmez).
Ortamlar: yerel (anahtarsız build + izole Postgres), CI (yerel Supabase), Vercel preview (PR), production.
