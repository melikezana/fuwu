---
name: fuwu-pm-baslat
description: FUWU ürün işinin giriş kapısı — kısa görüşme, kilitli bağlam bloğu, doğru komuta yönlendirme (fikir, ekran, mimari, geliştirme, QA, mağaza, lansman).
---
Amaç: "bir şey yapalım" ile başlayan isteği, tek bir komuta ve ölçülebilir bir çıktıya indirmek. Kurucu (Melike) ile Türkçe konuşulur; teknik jargon ancak gerektiğinde.

1. **Görüşme (en fazla 4 soru, tek mesajda)**: Kim için (müşteri / usta / çırak / admin)? Hangi yüzey (web, Expo uygulaması, usta paneli)? Beklenen sonuç (ekran, karar, belge, yayın)? Pilot sınırı (Kozyatağı, nakit/IBAN, komisyon 0) değişiyor mu?
2. **Kilitli bağlam bloğu** yaz ve onay iste. Şablon:
   ```
   BAĞLAM — <tarih>
   Hedef: … · Kullanıcı: … · Yüzey: … · Başarı ölçütü: … · Dokunulmayacaklar: …
   Kanıt kaynakları: docs/research/*, FUWU_MARKET_RESEARCH.md, docs/KNOWN_ISSUES.md, kod
   ```
   Kurucu "tamam" demeden ilerleme.
3. **Yönlendir** (tek komut): fikir/segment → `fuwu-fikir-dogrula`; rakip ekranı → `fuwu-ekran-blueprint`; yeni ekran → `fuwu-ekran-tasarim`; teknik karar → `fuwu-mimari-karar`; kod → `fuwu-ozellik-gelistir`; mobil hata avı → `fuwu-qa-mobil`; parlatma → `fuwu-20-detay`; mağaza metni → `fuwu-magaza-aso`; build/submit → `fuwu-magaza-yayin`; canlı doğrulama → `fuwu-surum-dogrula`; lansman → `fuwu-lansman-90`.
4. **Kanıt etiketleri** her çıktıda zorunlu (bkz. `docs/FUWU_KOMUTLAR.md`): `[BULUNDU: dosya/yol ya da bağlantı]`, `[ÇIKARIM]`, `[KURGU]`, `[ONAY-GEREKLİ]`, `[HİPOTEZ]`. Kaynaksız iddia etiketsiz kalamaz.
5. Çıktı kısa: önce sonuç, sonra gerekçe. Yapılmayan iş "yapıldı" yazılmaz; PASS / FAIL / BLOCKED / N/A ayrı yazılır.
