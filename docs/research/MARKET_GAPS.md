# FUWU — Pazar Boşlukları (kanıta dayalı, 14 Aralık 2026)

Her boşluk için: **Kanıt** (kaynaklı), **Kimin acısı** (müşteri / usta), **FUWU'nun mevcut karşılığı**, **Durum** (kapalı / kısmen / açık). Kaynak bağlantılarının tamamı `COMPETITOR_MATRIX.md` ve `RESEARCH_SOURCES.md` içinde.

---

## B1. Usta, iş almadan para ödüyor (lead/teklif ücreti öfkesi)

**Kanıt.**
- Armut: teklif ücreti müşteri başka ustayı seçse, iptal etse ya da talebi yeniden açsa bile iade edilmiyor (Armut'un Şikâyetvar yanıtı, 12 Mart 2026). Şikâyetvar'da "Bakiye" 501, "Teklif Ücreti" 170, "Teklif Sistemi" 179, "İade" 129 şikâyet; genel puan 45/100.
- Thumbtack: pro, müşteri yanıt vermese de lead için ödüyor; iade "bazı durumlarda" (moderatör, Mayıs 2026). Topluluk başlığı: "Why doesn't Thumbtack make its fee structure public?"
- Angi Leads: "You'll be charged for each new lead as soon as it's sent."
- Rated People: aynı lead 3 ustaya satılıyor; Checkatrade/Rated People aylık üyelik + 12 ay sözleşme.

**Kimin acısı.** Usta (özellikle küçük/bireysel). Dolaylı olarak müşteri: usta, ödediği teklif ücretini fiyata yansıtır ya da yanıt vermeyen müşteriye küser.

**FUWU karşılığı.** Lead/teklif ücreti yok; yalnızca **tamamlanan** işten %10 (pilotta 0). Usta hiç para yatırmadan takvimini açar.

**Durum: Kapalı (yapısal avantaj).** Riski: komisyon kapıda ödemede tahsil edilemiyor (şirketleşmeye kadar); usta sözleşmesi şart (bkz. COMPETITIVE_ADVANTAGE §3).

---

## B2. Fiyat işin başında belli değil

**Kanıt.**
- Armut modeli teklif toplama; fiyat usta-usta değişir, pazarlık telefonla. "Fiyatları" sayfaları yalnızca ortalama gösterir.
- Thumbtack/Angi teklif akışı; Angi yalnızca sınırlı kategoride "Book Now" ön fiyat.
- Urban Company ve Handy tam tersini yaptı ("fixed prices before you book, no hidden charges") ve bu modelin Hindistan/BAE'de ölçeklendiğini kanıtladı.
- Basın (Sabah, Temmuz 2025): İstanbul'da villa boyası 200.000 TL+, salon boyası 35.000 TL gibi örnekler — fiyat belirsizliği haber konusu.

**Kimin acısı.** Müşteri (sürpriz fiyat, pazarlık stresi), usta (fiyat kırma yarışı).

**FUWU karşılığı.** Paket + ekstra fiyatı satın almadan önce görünür; sepet sunucuda hesaplanır, istemci bağımsız doğrular; fiyat değişirse sipariş `price_changed` ile durur; ekstralar sipariş sonrası yalnızca **uygulama içi onayla** eklenir.

**Durum: Kapalı (ürün var).** Açık kısım: sabit fiyatın işe uymadığı durumlar (keşif gerektiren tadilat) için "keşif ücreti + sonra paket" akışı yok.

---

## B3. Randevu ve takvim platform dışında

**Kanıt.**
- Armut'ta teklif sonrası zaman planı telefonla; "randevulu usta" haberi iyi ustaya 15 gün–1 ay bekleme ve TikTok/Instagram'dan defter yönetimi anlatıyor.
- Taskrabbit, Urban Company, Temizlik Express gerçek slot seçimi sunuyor — yani müşteri bu deneyimi tanıyor.
- Thumbtack (Nisan 2026) artık uygulama içinde uygunluk görüp randevu alma ekledi; Angi "Book Now" aynı yönde.

**Kimin acısı.** Müşteri (gelecek mi, ne zaman?), usta (çakışan işler, boş saat).

**FUWU karşılığı.** Ustanın gerçek takviminden saat seçimi; satır kilidi (`FOR UPDATE`) ile aynı saate iki sipariş yazılamaz; sipariş anında `CONFIRMED`.

**Durum: Kapalı.** Açık kısım: usta tarafında takvim doldurma disiplinini sağlayacak araçlar (tekrarlayan müsaitlik, tatil, "bugün müsaitim" tek tuş) ve müşteri tarafında "en erken boş usta" sıralaması.

---

## B4. Kapıya gelen kişinin kim olduğu doğrulanmıyor

**Kanıt.**
- Uber TR: 3 adımlı sürücü doğrulama, telefon maskeleme, "Yolculuğumu Paylaş", acil düğme; "Tüm Uber yolculukları başından sonuna kadar GPS ile izlenir."
- Checkatrade: 12'ye kadar kontrol (kimlik, akreditasyon, mali). Taskrabbit: kimlik/tarama.
- Armut: müşteri telefon doğrulaması var; usta için belge/kimlik doğrulamanın kapsamı açıklanmamış; App Store yorumunda "çamaşır makinesini alıp geri getirmeyen usta" vakası.
- Hiçbir ev hizmeti rakibinde (incelenen) "kapıdaki kişi = uygulamadaki kişi" eşlemesi için **müşteriye verilen kod** veya **cihaz biyometrik onayı** bulunmadı.

**Kimin acısı.** Müşteri (eve kim giriyor?), özellikle kadın/yalnız yaşayan/yaşlı müşteri. Usta (sahte müşteri/adres).

**FUWU karşılığı.** Belge doğrulama matrisi + Face ID cihaz onayı + kapı kodu + canlı takip + çift taraflı puan.

**Durum: Kısmen kapalı.** Açık: telefon numarası maskeleme yok; "yolculuğu paylaş" benzeri "bu işi yakınımla paylaş" yok; Face ID'nin **kimlik doğrulaması değil cihaz onayı** olduğu müşteriye doğru anlatılmalı (proje kuralı).

---

## B5. Garanti var ama şartları belirsiz / takdire bağlı

**Kanıt.**
- Armut Garantisi şartlar sayfası otomatik erişime kapalı; mağaza açıklamasında yalnızca "Armut Garantisi ile çalışır".
- Taskrabbit Happiness Pledge "sole discretion", $10.000'a kadar, su hasarı ve birçok kalem hariç; yerel basında (NBC LA, WFTV) "sizi mutlu etmeyebilir" haberleri.
- Checkatrade garantisi "takdire bağlı, sigorta değil", £1.000, hane başına yılda 1.
- Thumbtack: $2.500 para iadesi / $100.000 hasar ama 45/14 gün bildirim ve kanıt zinciri şartı.

**Kimin acısı.** Müşteri (sorun çıkınca kimse sorumlu değil).

**FUWU karşılığı.** Sipariş durum makinesi + fotoğraf/durum geçmişi + admin uyuşmazlık paneli; para kapıda ödendiği için "ödemeyi tut" kaldıracı var (müşteri "Ödedim, Hizmeti Onayla" diyene kadar `PAID` yazılmaz).

**Durum: Açık (ürün politikası yok).** FUWU'nun yazılı, kısa, TL limitli bir "tekrar gelme / düzeltme" taahhüdü yok. Şirketleşme öncesi hukuki sınır var; ancak "7 gün içinde ücretsiz tekrar ziyaret" gibi **usta taahhüdü** (para değil, emek) modeli sunulabilir.

---

## B6. İş sırasında eklenen ücretler ("gelince fiyat değişti")

**Kanıt.**
- Armut usta şikâyetleri "anlaşılan işlerin son anda iptali"; müşteri tarafında teklif sonrası fiyat artışı tipik pazar şikâyeti (Şikâyetvar "Hizmet Veren" 624 şikâyet).
- Taskrabbit: harcamalar faturaya ayrı kalem; ücretler tamamlanınca tahsil.
- Urban Company "no hidden charges" vaadiyle konumlanıyor.

**Kimin acısı.** Müşteri (kapıda pazarlık), usta ("ekstra iş çıktı, parasını alamadım").

**FUWU karşılığı.** Ekstralar hizmete bağlı, aktif ve adet sınırlı; siparişe ad/fiyat/adet anlık kopya olarak yazılır, tetikleyici ile değiştirilemez; sipariş sonrası ekstra yalnızca müşteri uygulama içinde onaylarsa ücretlendirilir.

**Durum: Kapalı.** Açık kısım: usta tarafında "keşifte çıkan ekstra" için fotoğraf+onay akışının saha kullanımı pilotta ölçülmedi.

---

## B7. Ödeme ve emanet (escrow) ev hizmetinde yok

**Kanıt.**
- Bionluk, Airtasker, Taskrabbit, Urban Company: para platformda tutulur, iş onayında serbest bırakılır.
- Armut: ödeme platform dışı; FAST ile ödeme kaybı şikâyeti (14 Aralık 2026).

**Kimin acısı.** Müşteri (iş bitmeden ödeme baskısı), usta (ödeme alamama).

**FUWU karşılığı.** Şirketleşmeye kadar kapıda nakit/IBAN; iyzico sandbox altyapısı hazır.

**Durum: Açık (bilinçli erteleme).** Rakiplerin güçlü olduğu alan. Şirketleşince emanet + onay sonrası serbest bırakma + komisyon otomatik kesintisi devreye alınmalı.

---

## B8. Yapay zekâ ile kapsam/teşhis adımı

**Kanıt.**
- Thumbtack (Nisan 2026) aramayı kaldırdı: foto/ses/metin → sorular → özet → pro önerisi. Alıntı: "we've replaced traditional search altogether."
- Angi AI Helper (Nisan 2026): soru-cevapla talep, ~%30 eşleşme iyileşmesi iddiası.
- InstaService (Haziran 2026, $2M): "Ask AI" + bakım aboneliği.
- Armut'ta resmi yapay zekâ özelliği açıklanmamış; Türkiye'de bu adımı yapan ev hizmeti platformu bulunamadı.

**Kimin acısı.** Müşteri ("ne ustası lazım, hangi paket?"), usta (eksik tanımlı iş).

**FUWU karşılığı.** Hizmet asistanı (ürün içi; testler mock/fallback — proje kuralı 7 gereği "gerçek model testi" sayılmaz).

**Durum: Kısmen.** Fotoğraftan paket önerisi ("bu musluk → Paket B + ekstra X") ve usta için otomatik iş özeti açık.

---

## B9. Çift taraflı, karşılıklı etkileşimden arındırılmış değerlendirme

**Kanıt.**
- Airbnb: 14 gün, iki taraf da yazana/süre dolana kadar yayımlanmaz.
- Uber: çift taraflı puan, düşük puanda askıya alma.
- Checkatrade: sahte yorum tespiti ayda ~45.000 yorum; Armut'ta "hizmet alınmadan verilen olumsuz yorum" şikâyet başlığı var.

**Kimin acısı.** Usta (haksız yorum), müşteri (sahte yorum).

**FUWU karşılığı.** Çift taraflı puan var; yalnızca tamamlanan siparişte yorum (sahte veri yasağı).

**Durum: Kısmen.** Airbnb tipi "iki taraf da yazana kadar gizle" kuralı ve yorum doğrulama rozeti ("doğrulanmış sipariş") açık.

---

## B10. Tekrar eden iş / sadakat

**Kanıt.**
- Temizlik Express: haftalık/iki haftalık/aylık tekrar, aynı çalışanı tutma.
- Urban Company UC Plus, Airtasker $59/yıl üyelik, HomeServe abonelik, Angi Key.
- Armut'ta müşteri sadakat programı açıklanmamış; her ihtiyaçta yeniden talep.

**Kimin acısı.** Müşteri (aynı iyi ustayı yeniden bulmak), usta (düzenli gelir).

**FUWU karşılığı.** Yok (pilot).

**Durum: Açık.** "Ustamı tekrar çağır" + tekrar eden temizlik/bakım planı, komisyon modeliyle uyumlu ve Armut'un yapısal olarak yapamadığı (teklif modeli tekrarı cezalandırır) bir alan.

---

## B11. Usta tarafı araçlar ve kazanç şeffaflığı

**Kanıt.**
- Urban Company: ücretsiz eğitim, sigorta, ortalama net kazanç açıklaması; Checkatrade: faturalama/teklif uygulamaları, sigorta indirimi; Thumbtack: ServiceTitan/Housecall Pro entegrasyonu; UpSmith/Drillbit/Topline Pro: ustaya "yapay zekâ ofis".
- Armut usta tarafında "bakiye nereye gitti" şikâyetleri (Bakiye 501).

**Kimin acısı.** Usta.

**FUWU karşılığı.** Usta kazanç ekranı; her siparişte `commission_minor + customer_fee_minor` görünür ("Ustalardan alınacak FUWU payı").

**Durum: Kısmen.** Eğitim/sigorta/fatura aracı yok; şeffaf komisyon dökümü var.

---

## B12. Ölçek ve SEO: Armut'un kapatılamayan üstünlüğü

**Kanıt.** 2M hizmet veren, 14 ülke, 50M+ talep, ~2.000 kategori, ilçe × hizmet programatik sayfalar, App Store 158k puan. Aralık 2025 erişim engeli bile 1 gün içinde kaldırıldı.

**Durum: Açık ve kısa vadede kapanmaz.** FUWU'nun cevabı kategori genişliği değil, **dar ve derin** (seçili ilçe × seçili paket) olmalı; bkz. COMPETITIVE_ADVANTAGE §4.

---

## Özet tablo

| # | Boşluk | FUWU durumu | Öncelik |
|---|---|---|---|
| B1 | Lead/teklif ücreti | Kapalı | Mesajda kullan |
| B2 | Baştan sabit fiyat | Kapalı | Mesajda kullan |
| B3 | Gerçek takvim | Kapalı | Usta takvim araçları |
| B4 | Kapıdaki kişi doğrulama | Kısmen | Numara maskeleme, iş paylaşma |
| B5 | Yazılı garanti | Açık | Usta "tekrar gelme" taahhüdü |
| B6 | Ekstra onayı | Kapalı | Saha ölçümü |
| B7 | Emanet ödeme | Açık (ertelendi) | Şirketleşme sonrası |
| B8 | Yapay zekâ kapsam | Kısmen | Fotoğraftan paket önerisi |
| B9 | Airbnb tipi yorum | Kısmen | Gizleme kuralı |
| B10 | Tekrar/sadakat | Açık | "Ustamı tekrar çağır" |
| B11 | Usta araçları | Kısmen | Sonra |
| B12 | Ölçek/SEO | Açık | Dar-derin strateji |
