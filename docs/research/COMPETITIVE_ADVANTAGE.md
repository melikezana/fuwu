# FUWU — Gerçek Rekabet Avantajı ve Geride Kaldığımız Yerler (14 Aralık 2026)

Ölçüt: özellik sayısı değil, **müşterinin ve ustanın en çok değer verdiği sorunu kim daha iyi çözüyor**. Kanıtlar `COMPETITOR_MATRIX.md` ve `MARKET_GAPS.md`'de kaynaklı.

Müşterinin ev hizmetinde değer verdiği beş şey (rakip şikâyet/garanti sayfalarından çıkarılan ortak payda): (1) **Kaç para?** (2) **Ne zaman gelecek?** (3) **Kapıya kim gelecek?** (4) **İş bitince fiyat değişecek mi?** (5) **Sorun çıkarsa ne olacak?**
Ustanın değer verdiği üç şey: (a) **İş almadan para ödememek**, (b) **Boş saatini doldurmak**, (c) **Parasını almak**.

---

## 1. GERÇEK avantaj (yapısal, kopyalanması zor)

### 1.1 "Kaç para?" — Sabit fiyat, teklif yok
- Armut'un çekirdeği teklif toplama; sabit fiyata geçmesi usta tarafındaki teklif ücreti gelirini (Şikâyetvar'da 170+179+501 şikâyetlik "Teklif Ücreti/Teklif Sistemi/Bakiye" başlıkları) yok eder. Bu, **iş modeli çatışması**: Armut kopyalamak istese kendi gelirini keser.
- Uluslararası kanıt: Urban Company ve Handy sabit fiyatla ölçeklendi; Angi "Book Now"u ekledi ama lead gelirini bırakamadı (iki kanal yan yana).
- FUWU'da fiyat sunucuda hesaplanır, istemci bağımsız doğrular, değişirse sipariş durur (`price_changed`). Bu, "söylenen fiyat = ödenen fiyat" vaadini teknik olarak zorunlu kılar.

**Sonuç: Gerçek avantaj.** Mesaj: "Fiyatı gör, saati seç, ustayı gör; pazarlık yok."

### 1.2 "İş almadan para ödememek" — Lead/teklif ücreti yok, yalnızca tamamlanan işten %10
- Armut, Thumbtack, Angi, Rated People, Checkatrade: usta para yatırır ya da aylık öder; iş garantisi yok. Thumbtack topluluğunda lead fiyatı şeffaf değil; Angi "lead gönderilince tahsil".
- Airtasker %12,5–20 ve Bionluk (3.t. %20) tamamlanan işten kesiyor; FUWU %10 bunların altında, Urban Company'nin partner kazancı oranı (%28,3) ile kıyaslanınca çok altında.
- Pilotta 0 komisyon: usta için sıfır risk ile deneme.

**Sonuç: Gerçek avantaj (usta edinme için).** Risk: kapıda ödemede komisyon tahsili sözleşmeye bağlı (bkz. §3.1).

### 1.3 "Ne zaman gelecek?" — Gerçek takvim, anında onaylı randevu
- Armut: teklif → telefon → belirsiz zaman. Basın: İstanbul'da iyi ustaya 15 gün–1 ay bekleme, defter TikTok/Instagram'da.
- FUWU: ustanın gerçek boş saatinden seçim, satır kilidiyle çifte rezervasyon engeli, sipariş anında `CONFIRMED` + ustaya bildirim.
- Thumbtack (Nisan 2026) ve Angi bu adımı ekliyor; Türkiye'de Armut'ta yok.

**Sonuç: Gerçek avantaj (Türkiye'de).** Koşul: ustaların takvimini gerçekten açık tutması — pilotta ölçülecek tek en kritik metrik "takvim doluluk/doğruluk oranı".

### 1.4 "İş bitince fiyat değişecek mi?" — Ekstralar uygulama içi onaysız ücretlendirilmez
- Hiçbir incelenen rakipte "iş sırasında çıkan ekstra için müşteriden uygulama içi onay, onaysız ücret yok" kuralı resmi olarak yazılı değil; Taskrabbit yalnızca harcamaları faturada ayrı gösteriyor.
- FUWU: ekstra hizmete bağlı/aktif/adet sınırlı; siparişe değiştirilemez kopya yazılır (tetikleyici).

**Sonuç: Gerçek avantaj.** Kapıda pazarlık stresinin doğrudan cevabı; "Ustanın eklediği hiçbir kalem sen onaylamadan ödenmez."

### 1.5 "Kapıya kim gelecek?" — Face ID cihaz onayı + kapı kodu + canlı takip
- Uber'in yolcu güvenlik paketi (3 adım doğrulama, canlı konum, PIN) ev hizmetinde incelenen hiçbir platformda tam karşılığıyla yok; Checkatrade/Taskrabbit kayıt anında kontrol yapar, kapıdaki kişiyi eşlemez.
- FUWU'da belge doğrulama + cihaz onayı + müşteriye özel kapı kodu + canlı takip, "uygulamadaki usta = kapıdaki usta" eşlemesini kurar.

**Sonuç: Gerçek ama kısmi avantaj.** Dürüst sınır: Face ID kimlik doğrulaması değil, cihaz onayıdır (proje kuralı); bunu abartan pazarlama güveni geri teper. Eksik: numara maskeleme, "işi yakınımla paylaş".

---

## 2. Avantaj gibi görünen ama henüz KANITLANMAMIŞ alanlar

| Alan | Neden henüz avantaj değil |
|---|---|
| Yapay zekâ asistanı | Thumbtack ve Angi (Nisan 2026) çok daha derin bir deneyim yayınladı; FUWU'nun asistan testleri mock. Gerçek model + gerçek müşteri ölçümü olmadan "avantaj" denemez (kural 7). |
| Çift taraflı puan | Uber/Airbnb/Armut'ta da var. Fark yaratacak olan Airbnb tipi "iki taraf da yazana kadar gizle" ve "doğrulanmış sipariş" rozeti — henüz yok. |
| Uyuşmazlık/garanti | Admin panel ve kanıt zinciri var; müşteriye yazılı, limitli bir taahhüt yok. Rakiplerin garantileri takdire bağlı olsa da **yazılı ve rakamlı** (Thumbtack $2.500, Checkatrade £1.000, Angi satın alma bedeli). |
| Kapıda ödeme | Türkiye'de alışkanlık avantajı (Getir/Trendyol'daki gibi) ama emanet yok; usta "parasını alamama" riskini FUWU taşımıyor, usta taşıyor. |

---

## 3. GERİDE olduğumuz yerler (dürüst)

### 3.1 Komisyon tahsili ve ödeme altyapısı
Kapıda ödemede para ustada kalır; FUWU payı kayıtlı ama tahsili usta sözleşmesine bağlı. Airtasker/Bionluk/Urban Company/Taskrabbit parayı platformda tutup komisyonu otomatik kesiyor. **Şirketleşmeye kadar yapısal dezavantaj**; pilotta 0 komisyon bu açığı geçici olarak görünmez kılıyor.

### 3.2 Arz derinliği ve kategori genişliği
Armut 2M hizmet veren, 2.000+ kategori, 14 ülke. FUWU seçili ilçe × seçili paket. Müşteri "istediğim hizmet yok" derse sabit fiyat avantajı anlamsızlaşır.

### 3.3 Marka, SEO ve mağaza varlığı
Armut 15 yıl, App Store 158k puan, ilçe×hizmet programatik SEO; FUWU'nun mağaza uygulaması ve organik trafiği yok. Erişim engeli olayında bile Armut 1 günde döndü.

### 3.4 Garanti/sigorta
Taskrabbit $10.000 (takdire bağlı), Thumbtack $100.000 hasar, Checkatrade £1.000, Urban Company partner sigortası. FUWU'da sigorta ortaklığı ve yazılı garanti yok; şirketleşme öncesi hukuken de kısıtlı.

### 3.5 Usta tarafı eğitim ve araçlar
Urban Company eğitim+sigorta, Checkatrade faturalama/teklif araçları, Thumbtack yazılım entegrasyonları. FUWU'da yalnızca kazanç ekranı.

### 3.6 Numara maskeleme ve iletişim
Uber ve Thumbtack telefon numarasını gizliyor; FUWU'da müşteri-usta iletişimi doğrudan numara ile.

---

## 4. Strateji: Nerede kazanılır

1. **Dar ve derin, geniş ve sığ değil.** Armut'un ölçeğiyle yarışma; seçili ilçelerde 10–15 paket, takvimi gerçekten açık 50–100 usta. Müşteriye "bu pakette, bu ilçede, bu hafta kesin gelecek" vaadi. Ölçüt: takvim doğruluk oranı ve zamanında varış oranı.
2. **Usta edinme mesajı tek cümle:** "Teklif ücreti yok, bakiye yok; iş bitince %10 (pilotta 0)." Armut'un Şikâyetvar'daki en kalabalık başlıklarına (Bakiye/Teklif Ücreti/İade) doğrudan cevap. Usta ilk 30 günde kaç iş aldı — tek metrik.
3. **Müşteri mesajı:** "Fiyat baştan belli, saat sen seçersin, kapıya kim geleceğini görürsün, senin onayın olmadan hiçbir ekstra ödenmez." Dört vaat de bugün teknik olarak zorunlu kılınmış durumda; pazarlama bunların üzerine yazılmalı, yapay zekâ veya garanti gibi henüz kanıtlanmamış şeylerin değil.
4. **Yazılı, küçük, dürüst taahhüt:** Para garantisi yerine "7 gün içinde ücretsiz tekrar ziyaret" usta taahhüdü (sözleşmeye yazılır). Rakiplerin rakamlı ama takdire bağlı garantilerinin aksine, FUWU'nunki küçük ama net.
5. **Tekrarı ödüllendir.** "Ustamı tekrar çağır" + tekrar eden temizlik/bakım planı. Komisyon modeli tekrarı sever; Armut'un teklif modeli tekrarı cezalandırır — kopyalaması en zor alan.
6. **Şirketleşme sonrası ilk iş:** emanet ödeme + otomatik komisyon + numara maskeleme. Bu üçü kapanmadan "güven katmanı" iddiası yarım.
7. **Yapay zekâyı önce ustaya, sonra müşteriye.** Fotoğraftan paket+ekstra önerisi ve usta için otomatik iş özeti; gerçek model testleri raporlanmadan (kural 7) pazarlamada kullanılmaz.

## 5. Tek sayfa özet

| Müşteri/usta sorusu | Armut | Uluslararası en iyi | FUWU | Avantaj? |
|---|---|---|---|---|
| Kaç para? | Teklif, değişken | Urban Company sabit | Sabit paket + ekstra, sunucuda hesap | **Evet** |
| Ne zaman gelecek? | Telefonla | Taskrabbit/UC slot | Gerçek takvim, anında onay | **Evet (TR)** |
| Kapıya kim gelecek? | Profil/yorum | Uber tipi doğrulama (ev hizmetinde yok) | Belge + Face ID cihaz onayı + kapı kodu + canlı takip | **Kısmen** |
| Fiyat değişecek mi? | Sık şikâyet | Taskrabbit fatura ayrımı | Onaysız ekstra yok | **Evet** |
| Sorun çıkarsa? | Garanti şartları açk. | Yazılı ama takdire bağlı limitler | Admin + kanıt; yazılı taahhüt yok | **Hayır** |
| Usta: iş almadan ödeme? | Teklif ücreti, iade yok | Lead ücreti yaygın | Yok; %10 tamamlanan iş | **Evet** |
| Usta: parasını alır mı? | Platform dışı | Emanet | Kapıda; emanet yok | **Hayır (geçici)** |
| Ölçek/marka/SEO | Çok güçlü | Çok güçlü | Yeni | **Hayır** |
