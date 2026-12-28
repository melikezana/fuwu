---
name: fuwu-surum-dogrula
description: Yayınlanmış FUWU sürümünü önceden yazılmış senaryolara göre salt-okunur notlar — canlı site, usta paneli, Expo build. Veri yazmaz, sipariş oluşturmaz; PASS/FAIL/BLOCKED verir.
---
Salt-okunur: canlıda sipariş, usta, yorum, ödeme oluşturulmaz (sahte veri yasağı). Oturum gerektiren adımlar kurucunun kendi hesabıyla ya da izole ortamda (`npm run test:e2e`) koşar.

1. **Senaryolar önceden yazılır** (`docs/release/SURUM_<sürüm>.md`): her satır — kim, nerede, ne yapar, ne görmeli, kanıt türü (ekran görüntüsü / log / DB sorgusu salt-okunur). Senaryo yoksa `FUWU_RELEASE_CHECKLIST.md` ve `docs/MOBILE_SMOKE.md`'den türetilir, sonra kilitlenir.
2. **Canlı kontrol**: `https://www.fuwu.com.tr` ana sayfa ("Ne lazım?" var), `/services`, `/providers`, `/guven`, `/iletisim`; Fuwi'ye 3 standart soru (küçük iş, büyük iş, acil); giriş ekranı; usta paneli menüsü (Ekip ve Face ID dahil). Konsol hatası, kırık görsel, İngilizce metin not edilir.
3. **Arka uç**: Vercel deployment success; Supabase `schema_migrations` son sürüm dosya adıyla eşit; `ai_usage` son çağrılar (outcome/latency); Sentry'de yeni hata yok. Bunlar sorgudur, değişiklik değil.
4. **Mobil**: TestFlight/iç test build'i gerçek cihazda `docs/MOBILE_SMOKE.md`; cihaz yoksa BLOCKED.
5. **Not**: her senaryo PASS / FAIL / BLOCKED / N/A + kanıt. FAIL varsa `docs/KNOWN_ISSUES.md`'ye P0–P3; P0 ise kuruca hemen, geri alma önerisiyle (`yedek-*` dalı).
6. Kuruca: tek tablo + "yayın güvende mi?" tek cümle. Koşmayan senaryo PASS sayılmaz.
