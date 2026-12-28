# FUWU — Mağaza Yayın Hazırlığı (iOS / Android)

Durum (15 Aralık 2026): **BLOCKED — kurucu hesapları gerekiyor** (Apple Developer Program, Google Play Console, EAS). Kod ve metinler hazır; build alınmadı, mağazaya gönderilmedi, "yayımlandı" denmez.

## Kurucunun yapacakları (sırayla)
1. Apple Developer Program (bireysel ya da şirket; şirket için D-U-N-S) ve Google Play Console hesabı aç.
2. `npx eas login` → `eas build -p ios --profile production` ve `eas build -p android --profile production` (bu depo, `mobil-uygulama` dalı). İkonlar güncel (FUWU + HİZMET).
3. TestFlight ve Play iç test kanalına yükle; 2 cihazda (iOS + Android) `docs/MOBILE_SMOKE.md` listesini elle geç.
4. Mağaza formlarını aşağıdaki metinlerle doldur; gizlilik etiketlerini aşağıdaki tabloya göre işaretle.

## Mağaza metinleri
- **Ad:** FUWU – Ev Hizmetleri
- **Kısa açıklama (80):** Sabit fiyatlı usta: teklif bekleme, saat seç, kapıda güvenle başla.
- **Uzun açıklama:** FUWU ile evindeki işler için belgeleriyle doğrulanmış ustayı sabit fiyatla ve ustanın gerçek takviminden seçersin. Fuwi'ye sorununu yazar, söyler ya da fotoğrafını gösterirsin; uygun hizmeti ve en yakın boş saati bulur. Usta yola çıkınca haritada canlı görürsün; kapıda Face ID ve 6 haneli kapı koduyla doğru kişinin geldiğini bilirsin. İş sırasında ek bir şey çıkarsa önce sen onaylarsın; iş bitmeden ödeme yok. Numaran ustaya görünmez, mesajlaşma uygulama içinde. Şu an İstanbul'da (Kozyatağı ve çevresi) hizmet veriyoruz.
- **Anahtar kelimeler (iOS, 100):** usta,tesisatçı,elektrikçi,temizlik,klima,çilingir,ev hizmeti,tamir,montaj,istanbul
- **Kategori:** Yaşam Tarzı (iOS) / Ev ve Yaşam (Android)
- **Destek:** https://www.fuwu.com.tr/iletisim · **Gizlilik:** https://www.fuwu.com.tr/gizlilik · **Hesap silme:** https://www.fuwu.com.tr/hesap-silme (uygulama içinde Hesabım › Hesabı sil de var)
- **Sürüm notları 1.0.0:** İlk sürüm: Fuwi ile ihtiyaç analizi, sabit fiyatlı sipariş, canlı usta takibi, kapı kodu, ek iş onayı, bildirimler.
- **İnceleme notu / test hesabı:** Giriş e-posta koduyladır; inceleme için `apple-review@fuwu.com.tr` benzeri bir test hesabı ve sabit kod mekanizması kurucu tarafından Supabase'de oluşturulmalı (kodu bu belgeye yazma). Sipariş akışı için yayında en az bir gerçek usta gerekir; yoksa inceleme ekibine "pilot bölge, arz sınırlı" notu yazılır.

## Gizlilik etiketleri (Apple Privacy Labels / Google Data Safety)
| Veri | Toplanıyor | Amaç | Kullanıcıya bağlı | Takip |
|---|---|---|---|---|
| E-posta, ad, telefon | Evet | Hesap, sipariş, iletişim | Evet | Hayır |
| Hassas konum | Evet (yalnızca aktif siparişte, izinle) | Usta-müşteri buluşma doğrulaması, canlı takip | Evet | Hayır |
| Fotoğraf (kullanıcı yükler) | Evet | Fuwi analizi, destek | Evet | Hayır |
| Adres | Evet | Hizmet adresi | Evet | Hayır |
| Mesajlar | Evet | Sipariş içi iletişim | Evet | Hayır |
| Push token | Evet | Bildirim | Evet | Hayır |
| Ödeme bilgisi | Hayır (kapıda ödeme) | — | — | — |
| Kimlik belgesi | Müşteri uygulamasında hayır (usta web'de) | — | — | — |
Reklam takibi yok (`NSPrivacyTracking=false`), üçüncü taraf SDK yalnızca Expo/Supabase.

## Gereklilik kontrol listesi
- [x] Hesap silme uygulama içinde (Apple 5.1.1(v), Play).
- [x] Konum/kamera izin metinleri Türkçe ve amaç belirtiyor.
- [x] Çevrimiçi ödeme yok → uygulama içi satın alma kuralı tetiklenmez (hizmet fiziksel, kapıda).
- [x] Hedef SDK: Expo SDK 58 (güncel iOS/Android hedefleri).
- [ ] Ekran görüntüleri (6.7", 6.1", Android telefon) — build sonrası gerçek ekranlardan.
- [ ] Apple/Google hesapları, EAS build, iç test — KURUCU.
- [x] Crash izleme (Sentry mobil) kodda hazır — DSN, org/proje ve auth token EAS ortamına girilince aktif (README > Mağazaya çıkış).
