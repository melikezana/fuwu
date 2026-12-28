---
name: fuwu-20-detay
description: FUWU web ve Expo için 20 maddelik parlatma denetimi — iskelet yükleme, iyimser güncelleme, geri al, SWR, safe area, kod otomatik doldurma, tabular rakam, idempotency… Eksikleri ekler, değişenleri raporlar.
---
Kullanım: "Bu ekranı/uygulamayı 20 detay için kontrol et, eksikleri ekle, ne değiştirdiğini söyle." Her madde için: VAR `[BULUNDU: yol]` / EKLENDİ (PR) / UYGUN DEĞİL (neden). Renk belirteci ve ortak bileşen kuralı geçerli; çalışan özellik bozulmaz.

1. İskelet yükleme (spinner değil) — `src/components/ui` iskelet bileşeni; Expo'da aynı ritim.
2. İyimser güncelleme — mesaj gönderme, favori, adres ekleme; sunucu reddederse geri al + açıklama.
3. Komut menüsü — **webde yalnızca admin paneli** (`/admin`); müşteri/usta ekranlarında yok.
4. Klavye kısayol ipuçları — yalnızca admin.
5. "Emin misin?" yerine **geri al** bildirimi — adres silme, sepet; iptal/ödeme gibi geri alınamaz işlerde onay kalır.
6. Önbellekten göster, arkada yenile (SWR) — sipariş listesi, usta listesi; aktif sipariş durumu her zaman taze.
7. En çok açılan sayfaları ön-render — ana sayfa, `/services`, `/providers` (ISR/static); oturumlu sayfalar dinamik.
8. Bulanık görsel yer tutucu — usta/hizmet görselleri (`next/image` blur; Expo `expo-image` placeholder).
9. Sayfalar arası geçiş — web View Transitions; Expo Router geçişleri.
10. Çekerek kapatılan alt sayfalar — Expo'da sheet; webde mobil modal.
11. Yarıda kesilebilen animasyon — Fuwi "düşünüyor", harita hareketi.
12. Tahminî geri hareketi — Android `predictiveBackGestureEnabled` (bugün kapalı; aç ve test et).
13. Dokunma hedefi ikondan büyük — ≥ 44 px, `tests/quality` ve `e2e/responsive-accessibility` doğrular.
14. Safe area — çentik, alt çubuk, sabit alt gezinme.
15. Tek kullanımlık kod otomatik doldurma — giriş e-posta kodu ve kapı kodu: `autocomplete="one-time-code"` / `textContentType="oneTimeCode"`, `inputmode="numeric"`.
16. Tabular rakamlar — fiyat, sayaç, kapı kodu, acil iş sayacı.
17. Dengeli başlıklar — `text-wrap: balance`; son satırda tek kelime kalmaz.
18. Yumuşak sürekli köşeler — belirteçteki radius; Expo'da aynı değer.
19. Idempotency anahtarı — sipariş oluşturma (`idempotency_key`), ödeme, ek iş onayı; çift dokunuş iki kez yazmaz **(var, koru)**.
20. Alt menüde güvenli üçgen — yalnızca masaüstü admin menüleri.
Teslim: madde tablosu + PR bağlantısı + "doğrulanmadı" listesi.
