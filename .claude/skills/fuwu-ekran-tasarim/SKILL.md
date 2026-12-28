---
name: fuwu-ekran-tasarim
description: Yeni FUWU ekranı için tasarım — web ve Expo'da aynı kimlik (lacivert, turuncu, kırık beyaz), Türkçe metin, tüm durumlar, erişilebilirlik. "Uygulamamı tasarla" yerine kullan.
---
Girdi: ekranın amacı + kullanıcı (müşteri / usta / çırak).

1. **Kimlik**: renkler yalnızca `src/styles/globals.css` ve `design-system/fuwu/MASTER.md` belirteçleri; Expo'da `src/theme.ts` (mobil-uygulama dalı). Yeni renk, rastgele piksel, `!important` yok.
2. **Yerleşim**: önce 390 px (iPhone), sonra 320 ve 2560. Safe area (çentik, alt çubuk), klavye açıkken alan görünür, sabit alt gezinme içeriği kapatmaz. Dokunma hedefi ≥ 44 px; ikon küçükse hedef büyük.
3. **Metin**: sade, eylem önce, Türkçe karakterler doğru; İngilizce kelime yok. Buton = fiil ("Yola Çıktım", "Kodu göster"). Fiyat `tabular-nums`.
4. **Durumlar** (her ekranda zorunlu): yükleniyor (iskelet, spinner değil) · boş · hata (ne oldu + ne yapmalı) · çevrimdışı · izin reddi (konum/kamera/bildirim reddedilince akış bozulmaz).
5. **Güven dili**: Face ID "cihaz onayı", kimlik doğrulama gibi gösterilmez; konum yalnızca aktif siparişte; telefon maskeli.
6. **Teslim**: ekran başına bir blok — amaç, bileşen ağacı (mevcut `src/components/ui`'dan), metinler, durumlar, erişilebilirlik (odak sırası, `aria-live`, kontrast). İsteniyorsa Design artifact'ı; yoksa markdown `docs/ux/EKRAN_<slug>.md`.
7. Sonra `fuwu-ui-review` ile kalite suitine kayıt (herkese açık → `tests/quality/routes.ts`, oturumlu → `e2e/responsive-accessibility.spec.ts`).
