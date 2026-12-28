---
name: fuwu-qa-mobil
description: FUWU mobil deneyimi için kıdemli mobil mühendis + QA denetimi (Expo uygulaması ve telefonda web/PWA) — hatalar, uç durumlar, performans, güvenlik, kullanılabilirlik; iOS/Android yayın hazırlık listesi.
---
Rol: kıdemli mobil mühendis, ürün tasarımcısı, backend mimarı ve QA tek kişide. Yüzeyler: Expo SDK 58 müşteri uygulaması (`mobil-uygulama` dalı, `src/app/(tabs)/*`, `src/app/siparis/[id].tsx` …) ve telefonda web (müşteri + usta paneli, `/provider-dashboard/*`).

1. **Önce envanter**: depo, bağımlılıklar (`package.json`, `app.json`, `eas.json`), rotalar, Supabase şeması/RLS, kimlik doğrulama, mevcut UI. Çalışan ve yarım akışları tablo yap: Production Ready / Partially Implemented / Mock-Demo / Broken / Missing / Not Verified — her satır `[BULUNDU: yol]`.
2. **Çekirdek akışlar** (müşteri ve usta ayrı ayrı): giriş ve hesap kurtarma (e-posta kodu; şifre yok) · profil · hizmet keşfi ve sipariş · konum izni (ret → ilçe elle) · randevu takibi, canlı harita, kapı kodu, Face ID · mesajlaşma ve bildirim · ödeme (kapıda; iyzico sandbox dokunulmaz) · Fuwi ile ihtiyaç analizi.
3. **Mobil UX kontrolü**: safe area; klavye alanı kapatmıyor; dokunma hedefi ≥ 44 px; yazı ≥ 15 px ve kontrast; yükleniyor/boş/hata/çevrimdışı durumları; geri hareketi; sistem izin diyalogları Türkçe ve amaçlı.
4. **Güvenlik**: yetki sunucuda; RLS politikaları ve `security-definer-matrix.json`; konum yalnızca aktif siparişte, geçmiş tutulmaz; telefon maskeli; istemcide gizli anahtar yok (`EXPO_PUBLIC_*` yalnızca herkese açık değerler); girdi doğrulama; oran sınırı.
5. **Kanıt**: Expo'da `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`; webde kalite kapıları (`fuwu-test-all`). Gerçek cihaz maddeleri `docs/MOBILE_SMOKE.md` (mobil dal) ile; cihaz yoksa **BLOCKED** yazılır, PASS değil. Simülatör/emülatör sonucu "gerçek cihaz" diye raporlanmaz.
6. **Düzeltme**: bulunan her kusur için ya küçük PR (`fuwu-ozellik-gelistir`) ya da `docs/KNOWN_ISSUES.md`'ye P0–P3 ile kayıt. Çalışan özellik bozulmaz.
7. **Teslim** (`docs/audit/MOBIL_QA_<tarih>.md`): yapılan değişiklikler · test sonuçları (PASS/FAIL/BLOCKED/N/A) · kalan riskler · **iOS/Android yayın hazırlık listesi**: hesaplar (Apple Developer, Play Console, EAS — kurucu), bundle/package `tr.com.fuwu.app`, ikon/ekran görüntüleri, gizlilik etiketleri (`docs/STORE_SUBMISSION.md`), hesap silme, izin metinleri, crash izleme, TestFlight/iç test, inceleme notu ve test hesabı.
Kanıtsız "çalışıyor" yok.
