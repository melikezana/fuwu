@AGENTS.md

# FUWU — kalıcı proje kuralları

Bu kurallar FUWU üzerinde yapılan her değişiklik için zorunludur (insan ya da yapay zekâ fark etmez).

## Değişmez kurallar

1. **Bir özellik geliştirilirken başka özellik bozulamaz.** Değişiklikten sonra ilgili testler ve aşağıdaki kalite kapıları yeniden çalıştırılır.
2. **Her yeni sayfa responsive olmalıdır.** 320–2560 px arasında yatay taşma, kesilen form alanı, kırık görsel, sabit alt gezinmenin altında kalan içerik olamaz. Yeni herkese açık sayfa `tests/quality/routes.ts` listesine eklenir; oturumlu ekran `e2e/responsive-accessibility.spec.ts` listesine eklenir.
3. **Ortak tasarım sistemi kullanılır.** Renkler yalnızca mevcut belirteçlerden (`src/styles/globals.css`, `design-system/fuwu/MASTER.md`) gelir; yeni renk eklenmez, mevcut renk belirteci değiştirilmez. Rastgele piksel değeri, `!important` ve tek sayfalık özel bileşen yerine ortak bileşen (`src/components/ui`) kullanılır.
4. **Her kritik değişiklik regression test içerir.** Para, yetki, sipariş durumu, kimlik doğrulama, yapay zekâ cevabı ve veritabanı değişikliği testsiz birleştirilmez.
5. **Güvenlik kontrolleri atlanamaz.** Test geçsin diye güvenlik mekanizması kapatılmaz; başarısız test silinmez, atlanmaz, beklentisi gevşetilmez. `SECURITY DEFINER` fonksiyon `docs/security/security-definer-matrix.json` içine kaydedilir; her yabancı anahtarın indeksi olur.
6. **Sahte veri production'a giremez.** Sahte usta, yorum, fiyat, randevu, garanti ya da ödeme yoktur. Production'da test verisi oluşturulmaz, kullanıcı verisi silinmez. Testler yalnızca izole ortamda (yerel Supabase, anahtarsız build) çalışır.
7. **Test edilmemiş özellik tamamlandı olarak gösterilemez.** Raporlarda PASS / FAIL / BLOCKED / N/A ayrı yazılır; çalıştırılmayan test PASS sayılmaz. Mock/fallback testleri gerçek model ya da gerçek cihaz testi gibi raporlanmaz.
8. **Güncel commit doğrulanmadan yayın yapılamaz.** `main`'e birleştirme ve canlıya alma yalnızca CI'daki zorunlu işler yeşilken ve kurucunun açık onayıyla yapılır.

## Kurucu onayı gereken işlemler

Production veritabanı değişikliği, gerçek veri silme, canlı ödeme açma, ücretli servis/abonelik, `main` birleştirme, canlıya alma, mağaza yayını, komisyon ve hizmet bedeli gibi finansal kararlar ve geri alınamaz her işlem. Bunlar dışındaki teknik kararlar onay beklemeden alınır.

## Diğer sabitler

- Para tam sayı kuruş (`*_minor`) olarak tutulur; şirket kurulana kadar canlı tahsilat yoktur (kapıda nakit/IBAN). iyzico sandbox altyapısı korunur.
- Service role anahtarı frontend'e ya da mobil uygulamaya giremez; sızan anahtarın değeri hiçbir yere yazılmaz.
- Konum gereksiz yere kaydedilmez; Face ID cihaz onayıdır, kimlik doğrulaması gibi gösterilmez.
- Eski finans tabloları (`orders`, `order_payments`, `payouts`, `disputes`, `webhook_events`) koruma sözleşmesi gereği değiştirilmez.
- Yedek dalları üzerine yazılmaz ve zorla push yapılmaz; her canlıya alma sonrası site ve uygulama için yeni yedek dalı açılır.

## Kalite kapıları

| Komut | Ne doğrular |
|---|---|
| `npm run check:lint`, `npm run typecheck` | ESLint, TypeScript |
| `npm run test:unit`, `test:integration`, `test:security`, `test:mock` | İş kuralları, API güvenliği, sahte ortam akışları |
| `TEST_POSTGRES_BIN=… node scripts/test-backend-migrations.mjs` | Migration zinciri, RLS, indeks, security definer matrisi |
| `npm run check:build` | Production build |
| `npm run test:quality` | Herkese açık sayfalar: 14 genişlik × Chromium/Firefox/WebKit yerleşim, konsol/hydration hatası, CLS, kırık bağlantı/görsel, WCAG 2.1 AA, görsel regresyon |
| `npm run test:e2e` (CI: izole yerel Supabase) | Müşteri, usta, admin uçtan uca akışları ve rol ekranlarının responsive/erişilebilirlik denetimi |

Görsel temel görüntüler kendiliğinden güncellenmez; bkz. `tests/quality/README.md`.
