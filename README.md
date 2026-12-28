# FUWU Mobil (iOS + Android)

FUWU müşteri uygulaması: tek kod tabanı (React Native + Expo SDK 58, Expo Router, TypeScript) hem iOS hem Android'de çalışır.
Web sitesiyle aynı Supabase veritabanını ve aynı `/api/commerce/*` uçlarını kullanır; fiyat, saat ve sözleşme her zaman sunucuda doğrulanır.

## Ekranlar

| Sekme / ekran | Ne yapar |
|---|---|
| Ana Sayfa | İlçe seçimi, arama, sık ihtiyaçlar, aktif sipariş kartı, kategoriler (sitedeki gerçekçi görseller), 3 adım |
| Keşfet | Tüm kategoriler + hizmet arama |
| Kategori | Hizmet listesi, başlangıç fiyatı ve süre |
| Hizmet | Kapsam / dahil olmayanlar, paket ve usta seçimi, ekstralar (adet / aç-kapa), tahmini toplam |
| Randevu | İlçe, 7 günlük takvim, ustanın boş saatleri (`/api/commerce/slots`) |
| Ödeme | Adres + not, sunucu teklifi (`/api/commerce/quote`), ön bilgilendirme + mesafeli sözleşme onayı, 14 gün cayma, iyzico ile kart ödemesi |
| Siparişler / Sipariş | Durum takibi, kapı doğrulama kodu (6 hane), hizmeti onayla, iptal (cayma), destek, değerlendirme |
| Fuwi | Yapay zekâ asistanı: yazı + fotoğraf (kamera / galeri), uygun hizmete tek dokunuşla geçiş |
| Hesabım | Telefon (SMS kodu) veya e-posta koduyla giriş, yasal metinler, destek |

Supabase bilgileri girilmezse uygulama **demo modunda** açılır: örnek katalogla gezilebilir, örnek sipariş verilip takip adımları (kapı kodu, onay, değerlendirme) denenebilir; gerçek sipariş ve ödeme alınmaz.

### Pazar referanslarından gelen özellikler (v1.1)

| Özellik | Referans |
|---|---|
| İlk açılışta 3 adımlık karşılama (Hizmeti seç → Saatini al → Güvenle öde) | Getir, Urban Company |
| "En erken: Yarın 09:00" — ustanın ilk boş saati hizmet sayfasında | Urban Company ("Earliest") |
| FUWU güvencesi kutusu ve hizmet başına Sık Sorulanlar | Urban Company ("UC Promise", SSS) |
| Ödeme öncesi "Sonra ne olacak?" adımları | Dönüşüm/güven araştırmaları |
| Kayıtlı adresler (web hesabıyla ortak), ödeme adımında tek dokunuşla seçme ve kaydetme | Getir, Migros |
| Tekrar sipariş ver | TaskRabbit, Urban Company |
| Son aramalar ve "Hemen satın alınabilir" önerileri | Getir, Trendyol |
| Ana sayfada bilgi kartları ve yatay "Hemen satın al" vitrini | Getir, Urban Company |
| Yükleme iskeletleri (spinner yerine) | Modern mağaza uygulamaları |
| İki taraflı konum: yan yana gelince kapı kodu belirir, iş bitişi adreste çift onay | Martı TAG |

## Çalıştırma

```bash
npm install
cp .env.example .env      # değerleri doldur (aşağıda)
npx expo start            # telefondaki Expo Go ile QR kodu okut
```

`.env` değerleri Vercel'deki web ortam değişkenleriyle aynıdır:

- `EXPO_PUBLIC_SUPABASE_URL` = `NEXT_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_API_URL` = `https://www.fuwu.com.tr`

Kontroller: `npm run typecheck`, `npm run lint`, `npx expo export --platform ios --platform android` (paket derlemesi).

Tarayıcı önizlemesi: `npm run build:web` → `dist-web/` klasörü herhangi bir adreste (alt klasör dahil) açılır.

## Web tarafında gereken değişiklik

`backend/fuwu-web.patch` web deposuna şunları ekler:

1. **Mobil giriş (Bearer):** Uygulama çerez taşımaz; Supabase anahtarını `Authorization: Bearer` başlığıyla gönderir. Çerezli web akışı değişmez.
2. **İki taraflı konum (Martı TAG kalıbı)** — migration `20261201000100_two_sided_location_verification.sql`:
   - İki taraf da son 2 dakikada, ≤150 m doğrulukla konum gönderdiyse ve aradaki mesafe ≤200 m ise kapı kodu müşteride kendiliğinden belirir.
   - Usta kodu girerken kural yeniden denetlenir; o an müşterinin konumu "iş adresi" olur. İş bitişinde usta da müşteri de iş adresinde olmalıdır.
   - Başlamış işte konum paylaşımı sipariş kapanana kadar açık kalır (geç onay kilitlenmez). Koordinat karşı tarafa hiç gitmez; sipariş kapanınca silinir.
   - Kapı kodu süresi bitene kadar cihazda saklanır (ekran kapanıp açılınca kaybolmaz).
3. **Usta Face ID (passkey)** — migration `20261202000100_provider_face_start_verification.sql`:
   - Usta Paneli > Profil > "Face ID ile işe başlama": ekipteki her usta kendi telefonunu ekler.
   - "Hizmete Başladım"dan önce kayıtlı cihazlardan herhangi biriyle Face ID / parmak izi onayı zorunlu (10 dk geçerli, tek kullanımlık).
   - Yüz verisi cihazdan çıkmaz; yalnızca açık anahtar saklanır. İmza sunucuda (`@simplewebauthn/server`) doğrulanır; tablolar istemciye kapalıdır.
   - Sunucuda `SUPABASE_SERVICE_ROLE_KEY` tanımlı olmalıdır (ödeme/hak ediş için zaten gerekli).
4. **Sitenin yeni tasarımı:** fotoğraflı ana kart, fotoğraflı kategoriler, sade "Nasıl çalışır?", lacivert Fuwi AI kartı, maskotsuz AI işareti, düz alt sekmeler. Renk tokenları değişmedi.
5. **Mesaj, uygulama numarasıyla arama, çift taraflı puan** — migration `20261202000200_order_chat_calls_ratings.sql`:
   - Sipariş içi mesajlaşma (yalnızca o siparişin müşterisi ve ustası; iş bitiminden 24 saat sonra kapanır). Mesajlardaki telefon, e-posta ve IBAN veritabanında otomatik gizlenir.
   - "Ara": Netgsm Netsantral **Linkup** ile köprü arama. FUWU santrali önce arayanı, açınca karşı tarafı arar; iki taraf da yalnızca FUWU numarasını görür.
     Sunucu ortam değişkenleri (Vercel): `NETGSM_SANTRAL_USERNAME`, `NETGSM_SANTRAL_PASSWORD`, `NETGSM_SANTRAL_TRUNK`. Tanımlı değilken "Ara" kibar bir uyarı gösterir, mesajlaşma çalışır.
   - Usta da müşteriyi puanlar (1–5 yıldız + hazır etiketler, 14 gün içinde, bir kez). Ortalama ustalara 3 değerlendirmeden sonra görünür; müşteri kendi puanını Hesabım'da görür.
   - Usta yoldayken müşteri ustanın canlı konumunu haritada görür (yalnızca "Usta yolda" aşamasında, yalnızca o siparişte).
6. **Fuwi akışları:** "usta olmak istiyorum" → başvuru sihirbazı (`POST /api/provider-application`), "siparişim nerede" → siparişler. Sitedeki arama kutusunda sesli arama.

Kontroller: tip denetimi, eslint, birim testleri (317/317), güvenlik testleri (137/137), 94 migration ve 60 veritabanı kontrolü ile `next build` geçti. `npm audit --omit=dev`: 0 açık.

```bash
cd fuwu            # web deposu
git checkout -b mobil-konum-faceid
git apply ../fuwu-mobile/backend/fuwu-web.patch
npm install
```

Sonra üç migration Supabase'e uygulanır ve web yayına alınır (Vercel).

## Uygulamadaki yeni özellikler

- **Usta profili:** Fuwi kartında ustanın adına ya da fotoğrafına dokununca profil açılır: doğrulamalar (kimlik, telefon, FUWU onayı), deneyim, hizmetleri ve fiyatları, yalnızca tamamlanan işlerden gelen yorumlar. Fuwi'den gelindiyse önerilen saat altta hazırdır ("Onayla").
- **İki taraflı canlı takip (Martı TAG mantığı):** usta yoldayken usta ve sen aynı haritada; usta akıcı ilerler, aradaki yol kesikli çizgiyle görünür, üstte "yolda → yaklaşıyor (≤1 km) → kapıda (≤200 m)" ve tahmini varış. Yaklaşınca ve kapıya gelince titreşimle uyarılırsın. Konum 5 sn'de bir yenilenir; senin koordinatın ustaya gösterilmez. Demoda usta yola çıkınca haritada sana doğru yaklaşır.
- **Açık tema ve usta akışı:** Ana ekran açık zeminde. "Usta olmak istiyorum" denince Fuwi başvurunun üç adımını (bilgiler, belgeler, Face ID) sohbette anlatır; başvuru sonrası "Belgelerini yükle ve Face ID ekle" sitedeki aynı sohbeti açar (belgeler tek seferde, türlerine ayrılır).
- **Sesli komut:** tanıma son metni kesinleştirmeden biterse ekranda görünen metin gönderilir. Expo Go'da ses, sunucuda yazıya dökülür ve Vercel'de `OPENAI_API_KEY` ister; geliştirme sürümünde (EAS) cihazın kendi tanıması kullanılır.
- **Fuwi tek giriş (ana ekran):** "Ne lazım?" Mikrofona dokun ya da yaz. Fuwi ilçene hizmet veren ustalardan en yakın saati, puanı ve fiyatı en iyi olanı tek kartta sunar; "Onayla" seçili usta ve saatle doğrudan ödemeye geçer, "Değiştir" saat seçimini açar. Sitedeki aynı uç kullanılır (`/api/ai-assistant/analyze`, `district` ile `matches` döner). Demo modunda kart örnek katalogla hazırlanır.

- **Sesli komut:** ana sayfadaki mikrofon Fuwi'yi dinleme modunda açar; Keşfet'te de mikrofon var. Konuşman bitince (kısa sessizlikte) kendiliğinden gönderilir.
  Mağaza / TestFlight sürümünde cihazın kendi Türkçe tanıması kullanılır (`expo-speech-recognition`).
  Expo Go'da kısa ses kaydı (`expo-audio`) sunucuda yazıya dökülür; bunun için Vercel'de `OPENAI_API_KEY` ve `OPENAI_TRANSCRIBE_MODEL` tanımlı olmalı.
- **Keşfet:** alt menüden Keşfet'e dokununca eski arama temizlenir ve Keşfet'in ana görünümü açılır.
- **Akıllı arama:** "mutfakta su kaçağı var" gibi günlük dili hizmete çevirir, ilk adımı gösterir, "Fuwi'ye sor" ile devam eder.
- **Usta ol:** ana sayfadaki "Usta mısın?" kartı, Hesabım > "Usta ol" ya da Fuwi'ye "usta olmak istiyorum" demek: hizmet, ilçe, ad, telefon, deneyim adım adım sorulur.
- **Ortadaki Fuwi düğmesi:** demo modunda da cevap verir (cihazdaki kurallarla); gaz kokusu/yangın gibi acil durumda 187/112'ye yönlendirir.
- **Sipariş ekranı:** "Mesaj" ve "Ara (FUWU numarası)", usta yoldayken canlı harita ve tahmini varış süresi (`react-native-maps`; iOS'ta Apple Haritalar).
  Android mağaza sürümü için `app.json` içine Google Maps anahtarı eklenmelidir.

## Expo Go'da gerçek verilerle deneme

Anahtar `.env` dosyasında yoksa uygulama demo modunda açılır. EAS'e eklediğin anahtarı yerel dosyaya çekmek için:

```bash
npx eas-cli@latest env:pull --environment preview   # .env.local oluşur
npx expo start
```

## Konum ve sesli Fuwi

- "Konumumu kullan" GPS'ten ilçe, mahalle ve sokağı cihazın kendi adres çözümleyicisiyle bulur; konum telefonda saklanır.
- Önerilen ustada "1,2 km · ~5 dk" görünür (ustanın kayıtlı çalışma noktasından, yoksa ilçe merkezinden yaklaşık).
- Mikrofonla başlayan sohbette Fuwi cevabı sesli okur (expo-speech) ve soru sorduysa yeniden dinler; "onayla", "değiştir", "diğer" komutlarını anlar. Sohbet başlığındaki hoparlör düğmesi sesli yanıtı kapatır.

## Mağazaya çıkış (EAS Build)

Adres ve Supabase URL'si `eas.json` içinde hazır. Supabase anahtarını (Vercel'deki `NEXT_PUBLIC_SUPABASE_ANON_KEY`, herkese açık
"publishable" anahtar) bir kez EAS'e kendin eklersin; eklenmezse production derlemesi bilerek durur (uygulama demo modunda yayınlanmasın).

```bash
npx eas-cli@latest login
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value "<anahtar>" --environment production --environment preview --visibility plaintext
# İsteğe bağlı, Android canlı harita için (yoksa sade konum şeması gösterilir):
npx eas-cli@latest env:set --name GOOGLE_MAPS_ANDROID_API_KEY --value "<anahtar>" --environment production --visibility sensitive
# İsteğe bağlı, crash izleme (Sentry). DSN yoksa izleme kapalı; uygulama aynen çalışır.
npx eas-cli@latest env:set --name EXPO_PUBLIC_SENTRY_DSN --value "<dsn>" --environment production --environment preview --visibility plaintext
npx eas-cli@latest env:set --name SENTRY_ORG --value "<org-slug>" --environment production --environment preview --visibility plaintext
npx eas-cli@latest env:set --name SENTRY_PROJECT --value "<proje-slug>" --environment production --environment preview --visibility plaintext
npx eas-cli@latest env:set --name SENTRY_AUTH_TOKEN --value "<token>" --environment production --environment preview --visibility sensitive

npx eas-cli@latest build --platform android --profile preview      # test için .apk
npx eas-cli@latest build --platform all --profile production       # Play Store (.aab) + App Store
npx eas-cli@latest submit --platform android --latest
npx eas-cli@latest submit --platform ios --latest
```

- Paket adı / Bundle ID: `tr.com.fuwu.app`. Sürüm numaraları EAS'te tutulur ve her production derlemesinde kendiliğinden artar.
- iOS için Apple Developer hesabı (yıllık), Android için Google Play Console hesabı (tek seferlik) gerekir.
- Sesli komut ve Fuwi: Türkçe (varsayılan), English, العربية, Русский. Mağaza sürümünde cihazın kendi konuşma tanıması kullanılır;
  Expo Go'da ses sunucuda yazıya dökülür (Vercel'de `OPENAI_API_KEY`).

## Ekip, çeviri ve konuşarak sipariş

- **Gelecek kişi:** Usta işi ekibinden birine (çırak/kalfa) atadıysa sipariş ekranında adı görünür; işe başlarken o kişinin Face ID'si istenir. Ekip yönetimi ustanın web panelinde (Profil → Ekibim), ekip üyesi `fuwu.com.tr/ekip` sayfasını kullanır.
- **Mesaj çevirisi:** Karşı taraf başka dilde yazdıysa mesajın altında "Çevir" çıkar (Fuwi; sunucuda yapay zekâ anahtarı gerekir). Hazır yanıtlar mesaj kutusunun üstündedir.
- **Konuşarak sipariş:** Fuwi'de "Onayla" denince anlattıkların ustaya not olur, adres konumdan başlar; ödeme ekranında yalnızca kontrol edip onaylarsın.

## Mağaza inceleme kontrol listesi

- **Hesap silme (Apple 5.1.1(v), Google Play):** Hesabım → "Hesabımı sil" (iki adımlı onay). Web: `/account?view=settings`. Google Play Console'daki "Hesap silme URL'si": `https://www.fuwu.com.tr/hesap-silme`.
- **Şikâyet (Apple 1.2):** Sipariş mesajlaşmasında sağ üstteki bayrak simgesi → FUWU güven ekibine bildirim.
- **Gizlilik:** iOS gizlilik bildirimi (`ios.privacyManifests`) app.json'da; izin metinleri konum, kamera, galeri, mikrofon ve konuşma tanıma için tanımlı. Arka plan konumu kapalı.
- **Gizlilik politikası URL'si:** `https://www.fuwu.com.tr/kvkk` (konum, Fuwi yapay zekâ, ses ve hesap silme bölümleri güncel).
- **App Store Connect "Veri türleri":** İletişim bilgisi (ad, telefon, e-posta), konum (yaklaşık ve kesin, yalnızca uygulama işlevi için), kullanıcı içeriği (mesajlar, fotoğraf), satın alma geçmişi. Takip (tracking) yok.
- **İnceleme notu:** Test için bir müşteri hesabı ve giriş kodunu App Review Information bölümüne yaz (SMS kodu yerine e-posta ile giriş kullanılabilir).

## Bilinen sınırlar / sonraki adımlar

- iyzico ödeme sayfası uygulama içi tarayıcıda açılır; ödeme bitince kullanıcı tarayıcıyı kapatır ve sipariş ekranı durumu kendisi yeniler.
  Daha akıcı dönüş için `/api/commerce/payment-callback` yönlendirmesine `fuwu://siparis/<id>` desteği eklenebilir.
- Google ile giriş henüz yok (Supabase'de `fuwu://` yönlendirme adresi tanımlanınca eklenebilir).
- E-posta koduyla giriş için Supabase "Magic Link" e-posta şablonunda `{{ .Token }}` bulunmalı; telefonla giriş web'deki SMS ayarını kullanır.
- Kapıda ödeme admin ayarıyla açılırsa uygulamaya ikinci ödeme seçeneği olarak eklenebilir; şu an yalnızca online kart.
- Usta (partner) uygulaması bu projenin dışında; usta mesajları, müşteri puanlaması ve Face ID web'deki Usta Paneli'nden yapılır. Aynı altyapıyla ayrı bir sekme ya da uygulama olarak yapılabilir.
