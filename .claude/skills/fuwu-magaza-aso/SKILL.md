---
name: fuwu-magaza-aso
description: FUWU için App Store / Google Play optimizasyonu — Türkçe ad, anahtar kelimeler, açıklamalar, ekran görüntüsü senaryosu, konumlandırma; mağaza kurallarına uyum. "Uygulama açıklaması yaz" yerine kullan.
---
Temel: `docs/STORE_SUBMISSION.md` (mobil dal) — mevcut ad, kısa/uzun açıklama, anahtar kelimeler, gizlilik etiketleri. Buradan başla, sıfırdan yazma.

1. **Konumlandırma** (tek cümle, kanıtlı): sabit fiyat + belgeli usta + kapıda güven (Face ID, kapı kodu) + iş bitmeden ödeme yok. Pilot İstanbul/Kozyatağı — mağaza metninde dürüstçe yazılır.
2. **Anahtar kelimeler**: Türkçe arama dili (usta, tesisatçı, elektrikçi, temizlik, klima, çilingir, kombi, ev hizmeti, tamir, montaj, istanbul). iOS 100 karakter, virgül, boşluk yok, ad/alt başlıkta geçen kelime tekrar edilmez. Rakip kelimeleri (Armut vb.) yazılmaz. Arama hacmi iddiası yalnızca kaynaklı `[BULUNDU: bağlantı]`; yoksa `[HİPOTEZ]`.
3. **Metinler**: ad (30), alt başlık (30, iOS), kısa açıklama (80, Play), uzun açıklama (ilk 3 satır karar verdirir), sürüm notu. İngilizce kelime yok; "yapay zekâ" yerine "Fuwi" ne yapıyor anlatılır; "doğrulanmış" yalnızca belgeleri onaylanan usta için.
4. **Ekran görüntüleri** (6.7", 6.1", Android telefon): 5 kare senaryosu — Ne lazım? → sabit fiyatlı usta → saat seç → canlı harita + kapı kodu → iş bitti, kapıda öde. Gerçek ekranlardan; sahte usta/yorum/fiyat kullanılmaz.
5. **Uyum**: hesap silme uygulama içinde; konum/kamera izin metinleri amaçlı; çevrimiçi ödeme yok (uygulama içi satın alma kuralı tetiklenmez); gizlilik etiketleri tabloya göre; inceleme notu ve test hesabı (kod belgeye yazılmaz; kurucu Supabase'de oluşturur).
6. **Edinim**: mağaza dışı — Instagram @fuwuapp, Kozyatağı yerel içerik, usta tavsiyesi; `FUWU_30_DAY_GROWTH_PLAN.md` ile tutarlı.
Teslim: `docs/STORE_SUBMISSION.md` güncellemesi (PR) + kuruca "değişen 5 şey".
