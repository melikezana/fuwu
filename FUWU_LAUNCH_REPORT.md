# FUWU — Açılış Raporu (13 Aralık 2026)

Bu rapor eski raporların yerine geçer. Sayılar bugün gerçek sorgu ve testlerle yeniden ölçüldü; eski raporlardaki rakamlar esas alınmadı.

- İncelenen web commit'i: `046753e` (main), çalışma dalı `acilis-hazirlik`
- İncelenen mobil commit'i: `61e0f46` (`mobil-uygulama`; Expo SDK 58, aynı repo, ayrı dal)
- Production Supabase: `bjhyisomjadirdchruix` (yalnızca okuma sorguları; bu turda veri değiştirilmedi)

Durum etiketleri:
- **PASS:** Gerçek testle doğrulandı.
- **FAIL:** Hata var.
- **BLOCKED:** Dış bağımlılık ya da eksik yetki yüzünden doğrulanamadı.
- **N/A:** Bu yayının kapsamı dışında.

## 1. Yayın kararları

| Mod | Karar | Neden |
|---|---|---|
| PRELAUNCH (katalog, usta başvurusu, Fuwi, ön kayıt) | **GO** | Tüm testler geçti, canlıda çalışıyor. |
| PILOT (Kozyatağı, kapıda nakit/IBAN) | **NO-GO**, 2 manuel adımla GO olur | Yayında usta yok (4 ustanın 4'ü de yayında değil). Admin › Ayarlar'daki aracı hizmet sağlayıcı bilgileri (vergi no/TCKN, adres, telefon) boş; bu yüzden ödeme adımındaki yasal ön bilgilendirme tamamlanamıyor ve kod bu durumda siparişi bilerek açmıyor. Komisyon ve hizmet bedeli 13 Aralık'ta kurucu onayıyla 0 yapıldı (denetim kaydı var). |
| FULL PRODUCTION (online kart ödemesi) | **NO-GO** | Şirket, iyzico canlı hesabı, staging ortamı ve SMS sağlayıcısı yok. |
| iOS RELEASE | **NO-GO** | Apple Developer hesabı yok. Kod ve izin metinleri hazır. |
| ANDROID RELEASE (Google Play) | **NO-GO** | Google Play Console hesabı ve bildirimler için Firebase/FCM yok. APK derleniyor (EAS build `a70b919c`), ancak Play dışından kurulumda Android uyarı veriyor. |

## 2. Bu turda düzeltilenler

| Öncelik | Sorun | Düzeltme |
|---|---|---|
| P2 | Telefonlarda (≤430 px) "Ne lazım?" yazı kutusu ekrandan taşıyordu; gönder düğmesi kesik ve bölüm sağa kaymış görünüyordu. | `.fuwi-dock` ızgarası `minmax(0,1fr)`, `min-width:0`. 320–1920 px arasındaki 8 genişlikte sol ve sağ boşluk eşit ölçüldü. |
| P2 | "Nasıl Çalışır?" menü bağlantısı ana sayfada karşılığı olmayan bir çapaya gidiyordu (ölü bağlantı). | Ana sayfaya 4 adımlık, ödeme moduna göre değişen kısa "Nasıl çalışır?" bölümü eklendi. "Paran güvencede" sözü yalnızca kart açıkken görünüyor. |
| P2 | Paylaşım görseli SVG'ydi; WhatsApp ve iMessage önizleme göstermiyordu. Kök `/apple-touch-icon.png` 404 veriyordu. | 1200×630 PNG (FUWU logosu ve marka sloganı) eklendi, kök dokunma ikonları eklendi, service worker v4 (eski önbellek silinir). |
| P1 | İşte ek bir şey çıkınca usta ekleyemiyordu (Martı TAG "ek durak" gibi). | Usta sipariş ekranında hazır ekstralardan (fiyat katalogda) ya da kendi kalemiyle (ad + fiyat) ek iş önerir; müşteri web ve uygulamada onaylar/reddeder, onaylanan tutar kapıda ödenecek toplama eklenir. Bekleyen öneri varken iş kapanamaz; ikinci öneri açılamaz. Her iki tarafa bildirim gider. `commerce_propose_extra`, `commerce_order_extras_minor`. |
| P1 | Tesisatta yalnızca "Musluk montajı" vardı; Fuwi gider sorununda onu öneriyordu. | 11 hizmet kategorilere göre eklendi (fiyatsız; fiyatı usta paketiyle girer). Fuwi önerileri artık anlatılan soruna en yakın hizmeti önce gösteriyor. |
| P1 | %10 komisyon usta sayfasına, kazanç hesaplayıcıya ve Fuwi'ye sabit yazılmıştı; pilotta komisyonsuz başlama kararıyla çelişiyordu. | Komisyon ve hizmet bedeli Admin › Ayarlar'dan okunuyor (`services/commerce/platform-rates.ts`). 0 yapılınca tüm metinler "pilot dönemde yok" diyor. |
| P1 | Fuwi, Face ID'yi "kimliğini doğrular" diye anlatıyordu (aşırı iddia). | "Kayıtlı telefonunda Face ID ile cihaz onayı" olarak düzeltildi. Kimlik doğrulama belgelerle ayrıca yapılıyor. |
| P1 | Usta başvuru formu SMS kapalıyken "cep telefonunla giriş yapacaksın" diyordu. | Giriş yöntemine göre doğru metin gösteriliyor. |
| P3 | `test:provider-validation` betiği KVKK beyanı zorunlu olmadan önce yazılmıştı. | Betik güncellendi; beyansız başvurunun reddedildiği de ayrıca test ediliyor. |
| P2 | Bağımlılık güncellemesi denemesi (12 Aralık). | Next 16.5.1 geliştirme sunucusu proxy modülünü bulamıyor; supabase-js 2.120 ile telefon doğrulama E2E testi düşüyor. İkisi de geri alındı. Canlıda kullanılan paketlerde high/critical açık yok. |

Değişen dosyalar:
- `src/styles/fuwi-entry.css`
- `src/components/app/AppHome.tsx`, `AppHomeSections.tsx`
- `src/lib/seo.ts`, `public/og/fuwu-og.png`, `public/apple-touch-icon*.png`, `public/sw.js`
- `src/services/commerce/platform-rates.ts` (yeni)
- `src/components/providers/ProviderJoinIntro.tsx`, `ProviderEarningsCalculator.tsx`, `ProviderApplicationForm.tsx`
- `src/app/provider-application/page.tsx`
- `src/lib/ai/fuwu-knowledge.ts`, `src/app/api/ai-assistant/analyze/route.ts`
- `tests/unit/fuwi-knowledge.test.ts`, `scripts/test-provider-validation.ts`

## 3. Veritabanı (production, salt okunur doğrulama)

| Kontrol | Sonuç |
|---|---|
| Migration defteri ile repo | **PASS**: 106/106 sürüm birebir aynı, fark yok (en son `20261212000100`). 31 Ekim'deki defter uyumsuzluğu ve 42P07 hatası artık yok. |
| `orders` (eski) ve `commerce_orders` çakışması | **PASS**: İkisi de 0 satır; uygulama yalnızca `commerce_orders` kullanıyor. Yükseltme testi (gözlenen eski şema) geçti. |
| RLS | **PASS**: `public` şemadaki 66 tablonun 66'sında RLS açık. |
| Storage | **PASS**: `provider-verification-documents` özel (5 MB, pdf/jpg/png). Galeri ve profil kovaları yalnızca yayımlanan görseller için herkese açık. |
| Supabase güvenlik uyarıları | Bilgi: anonim çağrılabilen SECURITY DEFINER fonksiyonlarının hepsi herkese açık katalog/teklif/slot verisi döndürüyor (bilinçli). Parola sızıntı koruması uyarısı, şifresiz giriş kullanıldığı için etkisiz. |
| Test verisi | **PASS**: Sipariş 0, yorum 0. 4 usta kaydının hiçbiri yayında değil; müşteriye sahte usta gösterilmiyor. 12 kullanıcı var, bunlardan biri 12 Aralık e-posta testinin `example.com` hesabı (silinmesi kurucu onayıyla). |
| Kapı, başlama ve teslim kodları | **PASS** (kod ve DB testleri): Kodlar özetlenerek (hash) saklanıyor, tek kullanımlık ve süreli. 5 hatalı denemede kilitleniyor. 108 DB kontrolü geçti. |
| Bölgeler | 39 ilçenin 39'u açık. Admin › Katalog'dan açılıp kapatılabiliyor. Usta olmayan ilçede Fuwi ve site "henüz usta yok" diyor (canlıda Ataşehir ile görüldü). |
| Staging ortamı | **BLOCKED**: Barındırılan bir staging Supabase yok. `audit:migrations:readonly` bu yüzden BLOCKED. Yükseltmeler gerçek PostgreSQL üzerinde yerel olarak test edildi. |

## 4. Gerçek test sonuçları (13 Aralık, bu dal)

| Komut | Sonuç |
|---|---|
| `check:lint`, `typecheck` | PASS |
| `test:unit` / `test:unit:coverage` | PASS, 485/485 |
| `test:security` | PASS, 166/166 + statik sınır taraması (646 dosya) + bağımlılık denetimi (yalnızca geliştirme aracında 3 orta seviye, high/critical yok) |
| `test:mock` | PASS, 77 |
| `test:integration` | PASS, 504 (106 migration, gözlenen eski şemadan yükseltme dahil) |
| `test:backend:migrations` / `:upgrade` | PASS, 70 / 71 kontrol |
| `test:commerce:db` | PASS, 108 DB kontrolü (gerçek PostgreSQL) |
| `test:http` | PASS, 20 HTTP koruma kontrolü |
| `test:pentest` (yerel production build) | PASS, 79 kontrol, 0 hata |
| `test:backend:reliability` | PASS, 20 hata enjeksiyonu kontrolü |
| `test:commerce:payment` | PASS, 28 (iyzico sandbox, sahte HTTP ile) |
| `test:phase3`, `test:provider-validation` | PASS |
| `eval:assistant` | PASS (kural tabanlı yedek): kategori 62/62, acil durum 12/12, yanlış alarm 0. Gerçek model ölçümü BLOCKED (bu ortamda API anahtarı yok). |
| `check:build` | PASS |
| `test:e2e:commerce` / `:prelaunch` | CI'da `local-supabase-e2e` ile çalışıyor (yerel Supabase ve Playwright). Bu dalın CI sonucu PR'da. |
| `test:assignment-race`, `test:provider-matching`, `test:review-submission`, `test:customer-payment` | BLOCKED: yalıtılmış test Supabase'i istiyor; aynı akışlar CI E2E'de kapsanıyor. |
| `audit:public-visibility`, `preflight`, `test:release` | BLOCKED: production gizli anahtarları ve site adresi gerekiyor; bu ortama bilinçli olarak verilmedi. |

Gerçek cihaz testleri **BLOCKED**: iPhone için Expo Go oturumu kurucunun bilgisayarında açılamadı (Node 20 ile tünel hatası). Android APK derleniyor ama kurulumda Play Protect uyarısı çıkıyor.

## 5. Ürün alanları

| Alan | Durum | Not |
|---|---|---|
| Web (fuwu.com.tr) | PASS | Canlıda tarayıcıyla kontrol edildi: ana sayfa, Fuwi, usta başvurusu, ilçe seçimi, "usta yok" durumu. |
| Müşteri paneli | PASS (CI E2E) | Siparişlerim, mesajlar, değerlendirme, adresler, hesap silme. |
| Usta paneli | PASS (CI E2E) | Onay bekleyen usta dokunulan 3 adım görüyor (Başvuru › Belgeler › Face ID). |
| Admin | PASS (güvenlik testleri) | Admin yetkisi sunucuda kontrol ediliyor; URL değiştirerek erişim engelleniyor (security ve pentest). |
| Fuwi | PASS | Canlıda gerçek bir arıza sorusuna analiz ve dürüst "usta yok" yanıtı verdi. Korumalar: kişi başı 8 istek/10 dk, saatlik site bütçesi 300, kişisel veri maskeleme (TCKN, IBAN, kart, telefon, e-posta), prompt injection tespiti, 60 sn süre sınırı, en fazla 1200 çıktı token'ı, devre kesici ve kural tabanlı yedek. Akışlı (streaming) yanıt ve admin operasyon asistanı **yok**; vaat edilmiyor. |
| Fuwi maliyeti | Tahmin | gpt-6-luna fiyatı 1M girdi token'ı $0,10, 1M çıktı token'ı $0,50. Arıza mesajı başına ~8 bin girdi + ~600 çıktı ≈ $0,0011. Platform soruları ücretsiz (bilgi tabanı). Pilotta ayda 1.000 sohbet ≈ $1–2. Bütçe sınırıyla teorik üst sınır ≈ $300/ay. |
| Face ID | PASS (kod ve E2E) | Cihaz biyometrisi (WebAuthn passkey). Kimlik doğrulaması değildir; metinler buna göre düzeltildi. Production'da kayıtlı cihaz sayısı: 0. |
| Canlı konum ve kapı kodu | PASS (kod ve E2E) | Konum ≤2 dk taze ve ≤150 m doğrulukta olmalı. Kod, yan yana (≤200 m) olunca açılıyor. Konum çalışmazsa elle onay yolu var. Konum günlüğe yazılmıyor. |
| SMS ile giriş | BLOCKED | Netgsm aboneliği yok. Telefonla giriş sitede ve uygulamada gizli; e-posta ile giriş açık. |
| Numarası gizli arama | BLOCKED | Santral sağlayıcısı yok. "Ara" düğmesi gizli; mesajlaşmada numaralar gizli. |
| E-posta ile giriş | PASS | Gmail SMTP, 12 Aralık'ta gönderim testi başarılı. |
| Ödeme | N/A (pilot) | Kapıda nakit ya da IBAN. iyzico sandbox ve pazaryeri altyapısı duruyor (28 sahte HTTP testi), canlı tahsilat kapalı. Tutarlar tam sayı kuruş (minor) olarak tutuluyor. |
| iOS uygulaması | BLOCKED | Paket kimliği `tr.com.fuwu.app`. İzin metinleri Türkçe, hesap silme var. Apple Developer hesabı yok. |
| Android uygulaması | BLOCKED | APK derleniyor. Play Console ve Firebase (anlık bildirim) yok. |

## 6. Güvenlik

| Kontrol | Sonuç |
|---|---|
| Git geçmişinde gizli anahtar (web ve mobil, tüm dallar) | Bulunmadı. Eşleşmelerin tamamı test sabitleri (`*-SECRET-VALUE-*`). |
| Repoya girmiş `.env`, sertifika ya da `google-services.json` | Yok. Yalnızca örnek dosyalar var ve gerçek değer içermiyor. |
| Servis rolü anahtarı | Yalnızca sunucuda; tarayıcıda yüklenirse hata fırlatıyor. Derlenmiş istemci paketlerinde ve mobil kaynakta bulunmadı. |
| CSRF, açık yönlendirme, rate limit, dosya türü (MIME) kontrolü, IDOR | PASS (security 166 test + pentest 79 + HTTP 20). |
| Dış ikili dosya ile gizli anahtar taraması (gitleaks) | Kurulumu ortam kuralı gereği engellendi. Yerine git ve grep ile desen taraması yapıldı. |

## 7. Ortam değişkenleri (yalnızca adlar; değerler raporda yok)

Canlıda ayarlı olduğu çalışan özelliklerden anlaşılanlar:
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- SMTP (Supabase panelinde)

Eksik olduğu için ilgili özelliğin kapalı olduğu değişkenler:
- `SMS_PROVIDER`, `NETGSM_USERCODE`, `NETGSM_PASSWORD`, `NETGSM_HEADER`, `SUPABASE_SEND_SMS_HOOK_SECRET`
- `NETGSM_SANTRAL_USERNAME`, `NETGSM_SANTRAL_PASSWORD`, `NETGSM_SANTRAL_TRUNK`
- `IYZICO_API_KEY`, `IYZICO_SECRET_KEY` (canlı)

Mobil (EAS) tarafında FCM servis hesabı ve `google-services.json` gerekiyor (Android bildirimleri için).

## 8. Yedek ve geri alma

- Her yayından önce aynı commit'e bir yedek dal açılıyor:
  - Web: `yedek-2026-12-12-usta`, `yedek-2026-12-13-tarama`, bu turun yedeği.
  - Mobil: `mobil-yedek-…` adıyla aynı düzende.
- Geri alma: Vercel › Deployments'ta önceki sürüm "Promote to Production", ya da main'i yedek dala döndüren bir PR. Veritabanında bu turda değişiklik yok.
- Supabase yedekleri: plana bağlı. Günlük otomatik yedek ücretli planlarda var; bu ortamdan plan görülemedi, Supabase › Database › Backups ekranından kontrol edilmeli (BLOCKED).

## 9. Kurucunun yapacakları (sırayla, en az adım)

1. **Admin › Ayarlar:** Aracı hizmet sağlayıcı bilgilerini doldur (vergi no ya da TCKN, açık adres, telefon). Bunlar olmadan sipariş açılmıyor. Kimlik numarası sohbete yazılmaz; yalnızca bu ekrana girilir.
2. **İlk ustaları yayına al:** Bekleyen başvuruların hiçbirinde yüklenmiş belge yok; belgesiz onay verilmedi. Ustalar QR ya da `/?fuwi=usta` ile başvurup belgelerini yüklesin, Face ID eklesin, hizmetini ve takvimini açsın. Sonra Admin › Başvurular'dan onayla, Admin › Ustalar'dan yayına al.

Yapıldı (13 Aralık): komisyon ve hizmet bedeli 0; kataloğa 11 yeni hizmet (tesisat, elektrik, klima/beyaz eşya, montaj dalları); iş sırasında ek iş (usta önerir, müşteri onaylar, toplam güncellenir).

3. **Hesaplar (şirket kurulunca):**
   - Netgsm: SMS ile giriş ve santral.
   - iyzico canlı: kartla ödeme.
   - Apple Developer: iOS.
   - Google Play Console ve Firebase: Android mağaza ve bildirimler.
   - Staging Supabase projesi: tam production kararı için.
