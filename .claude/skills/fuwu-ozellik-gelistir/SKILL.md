---
name: fuwu-ozellik-gelistir
description: Bir FUWU özelliğini üretime hazır geliştirme akışı — dal, dilimleme, kod, testler, kalite kapıları, PR. "Bana bir uygulama yap" yerine kullan.
---
Önkoşul: şartname ya da en az kabul ölçütleri (yoksa önce `fuwu-ekran-blueprint`). Kurucu onayı gereken işler (prod DB, para, yayın) `CLAUDE.md`'de.

1. **Keşif (yazmadan önce)**: ilgili `src/services/*`, `src/app/api/*`, migration ve testleri oku; neyin zaten var olduğunu `[BULUNDU]` ile yaz. Var olanı yeniden yazma.
2. **Dal**: `git checkout -b <kisa-turkce-ad>` (main'den). Mobil için `mobil-uygulama` dalından `mobil-<ad>`.
3. **Dilim**: en küçük çalışan parça → tam akış → parlatma. Her dilim ayrı commit; mesaj Türkçe, ne/neden.
4. **Kod kuralları**: ortak bileşen (`src/components/ui`), belirteç renkler, Türkçe metin, para `*_minor`, hata yolu kullanıcıya ne yapacağını söyler, `console.log` yok, gizli anahtar yok. Sunucu yetkisi: her API route `getServerAuthContext` + sahiplik kontrolü; RLS'ye güvenip istemciden geçme.
5. **Testler (kritik değişiklikte zorunlu)**: iş kuralı → `tests/unit`; API güvenliği → `tests/security`; DB/RLS → `scripts/trust-db-checks.mjs`; akış → `e2e/*.spec.ts`. Başarısız test silinmez, gevşetilmez.
6. **Kapılar**: `npx tsc --noEmit -p .`, `npm run -s check:lint`, `test:unit`, `test:security`, `test:mock`, `TEST_POSTGRES_BIN=… node scripts/test-backend-migrations.mjs`, `check:build`. Sonra `git checkout -- artifacts/ AGENTS.md`. Mobilde `npx tsc --noEmit` + `npx expo lint` + `npx expo-doctor`.
7. **PR**: başlık Türkçe; gövde: ne değişti, nasıl doğrulandı (PASS/FAIL/BLOCKED), migration var mı, kurucu kararı gerekiyor mu. CI yeşil + kurucu onayı → `fuwu-release`.
8. Rapor: 5 satır, önce sonuç. Test edilmeyen şey "çalışıyor" yazılmaz.
