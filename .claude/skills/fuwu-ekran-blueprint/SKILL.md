---
name: fuwu-ekran-blueprint
description: Rakip ya da örnek ekran görüntüsünü FUWU'ya uyarlanmış ürün şartnamesine çevirir — akış, bileşenler, veri, arka uç, test. Kopya değil uyarlama.
---
Girdi: 1–5 ekran görüntüsü (Armut, Urban Company, Uber vb.) + "bunu FUWU'da nasıl yaparız?"

1. **Oku**: her ekranı tek satırda özetle (amaç, ana eylem, durumlar). Marka, logo, metin ve görsel **kopyalanmaz**; yalnızca kalıp alınır.
2. **FUWU karşılığı**: hangi yüzey (web `src/app/*`, Expo `src/app/(tabs)/*`), hangi mevcut bileşen (`src/components/ui`, `commerce/*`, `fuwi/*`) ve hangi RPC/tablo bunu zaten yapıyor? Kod yolu `[BULUNDU: yol]` ile. Yoksa "yok" de; tahmin etme.
3. **Şartname** (`docs/specs/<slug>.md`):
   - Kullanıcı hikâyesi (müşteri / usta / çırak), kabul ölçütleri (Given/When/Then, Türkçe).
   - Ekran listesi + durumlar: yükleniyor / boş / hata / çevrimdışı / izin reddi.
   - Veri: yeni sütun/tablo gerekiyor mu? Varsa RLS, indeks, definer matrisi notu; para `*_minor`.
   - Güven ve KVKK: konum gereksiz kaydedilmez, telefon maskeleme, Face ID cihaz onayıdır.
   - Test planı: unit / security / trust-db-checks / e2e (hangi dosyaya).
   - Dışarıda bırakılanlar ve nedeni.
4. **Yol haritası**: 3 dilim (çalışan en küçük parça → tam akış → parlatma); her dilim ayrı PR.
5. Çıktı kanıt etiketli; rakip bağlantıları `docs/research/`'e. Kuruca: 5 satır özet + "bunu yapalım mı?" sorusu — kod yazılmaz.
