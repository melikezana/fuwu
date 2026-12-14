# FUWU — 30 Günlük Lansman ve Büyüme Planı (Kozyatağı pilotu)

Tarih: 15 Aralık 2026. Hedefler **hedeftir, mevcut sayı değildir**: 30 doğrulanmış usta · 100 gerçek müşteri kaydı · hukuki/operasyonel koşullar sağlanınca ilk 30 tamamlanmış hizmet. Kapıda nakit/IBAN; komisyon pilotta %0 (admin ayarı; kampanya bitince uygulanacak oran şeffaf gösterilir).

Satılan şey teknoloji değil: müşteriye **zaman, güven, rahatlık, şeffaflık**; ustaya **gerçek iş, emeğin korunması, adil kazanç, kolay yönetim**. Araştırma dayanağı: `docs/research/OPPORTUNITY_MATRIX.md`.

## Kanal önceliği
1. **Usta kazanımı (önce arz):** sahadan — Kozyatağı/Kadıköy/Ataşehir'deki tesisatçı, elektrikçi, klima servisi, temizlik ekipleri; nalbur ve yapı marketler; WhatsApp Business; usta QR kartı (`/tmp/qr/fuwu-usta-qr.png` → `?fuwi=usta`).
2. **Müşteri:** apartman/site yönetimleri (kapıcı ve yönetici grupları), Instagram/TikTok kısa video, Google organik (ilçe × hizmet sayfaları yalnızca gerçek arz olan ilçelerde), mahalle işletmeleri (kafe panoları, kuru temizleme).
3. **Sosyal kanıt:** gerçek tamamlanmış işten yorum; sahte hikâye yok.

## Haftalık takvim

| Hafta | Usta tarafı | Müşteri tarafı | Ölçüm (kurucu paneli) |
|---|---|---|---|
| 1 (15–21 Ara) | 40 saha ziyareti, 15 QR kart; hedef 10 başvuru, 5 yayın | 3 site yönetimiyle görüşme; 5 Reels (ustaların gerçek işleri, izinle) | `provider_onboarding_completed`, yayındaki usta |
| 2 (22–28 Ara) | 10 başvuru daha; her yeni ustaya takvim açma ve Face ID kurulumu 15 dk telefonla | Site gruplarına "ilk 50 sipariş komisyonsuz, kapıda öde" duyurusu; Google İşletme Profili | `category_viewed`, `booking_started` |
| 3 (29 Ara–4 Oca) | Kapasite boşluğu olan kategoriye odak (Fuwi "usta yok" talepleri kurucu panelinde) | 20 müşteri mülakatı (soru seti aşağıda); Reels devam | kesinleşen/tamamlanan sipariş, iptal oranı |
| 4 (5–11 Oca) | Sık iptal eden usta görüşmesi; en iyi 5 ustayı öne çıkar | Tekrar kullanım kampanyası ("aynı ustayı yeniden al") | tekrar kullanım, uyuşmazlık, destek |

## Deneyler (hipotez → ölçüt → sonuç)
| Deney | Hipotez | Başarı ölçütü | Sonuç |
|---|---|---|---|
| Ana sayfa değer önerisi A/B (Fuwi "Ne lazım?" vs kategori ızgarası ilk ekran) | Konuşma başlangıcı dönüşümü artırır | `ai_diagnosis_started` → `booking_started` ≥ kategori yolu | ölçülmedi |
| Fiyatın kartta görünmesi | Şeffaf fiyat `booking_started` oranını artırır | +%20 | ölçülmedi |
| Hatırlatma + Rescue | Usta iptal/no-show oranı < %5 | `booking_cancelled{provider}` / kesinleşen | ölçülmedi |
| Komisyon modeline usta tutumu | %10 kabul edilir | 20 mülakatta ≥15 "evet" | yapılmadı |

## 20 müşteri / 20 usta mülakatı — soru seti (20 dk)
**Müşteri:** Son usta deneyimin? Nasıl buldun? Ne ters gitti (gelmedi, ek ücret, kalite)? Yabancıyı eve almak konusunda ne hissettin? Fiyatı baştan görmek ne kadar önemli? Kapıda ödeme mi kart mı? Bir uygulamadan neyi beklersin? Hangi hizmeti ilk denersin? Tekrar kullanır mısın? Ne olursa vazgeçersin?
**Usta:** İş nereden geliyor? Armut/teklif ücreti deneyimin? Aylık kaç iş kaçırıyorsun (iptal/sahte)? Takvimini nasıl tutuyorsun? %10 komisyon adil mi? Face ID ve kapı kodu seni rahatsız eder mi? Hangi günler boş? Belgelerin hazır mı? Ne olursa platformu bırakırsın?

Gerçekleşmeyen görüşme yapılmış gibi raporlanmaz; sonuçlar `docs/research/INTERVIEWS.md`'ye tarih ve sayıyla eklenir.

## 20 kısa video senaryosu (15–30 sn, gerçek usta/iş, izinle)
1 "Teklif bekleme, saat seç" · 2 Kapı kodu nasıl açılır · 3 Ustan yolda (canlı harita) · 4 Face ID ile başlar · 5 Ek iş onayı ekranı · 6 "İş bitmeden ödeme yok" · 7 Fuwi'ye fotoğraf göster · 8 Sesle anlat · 9 Usta: "teklif parası ödemiyorum" · 10 Usta: takvimini aç · 11 Usta: 5 dakikada başvuru · 12 Gerçek iş: musluk · 13 Gerçek iş: priz · 14 Gerçek iş: klima bakım · 15 Site yöneticisi anlatır · 16 "Numaran gizli kalır" · 17 Rescue: usta gelemezse · 18 Yakınınla paylaş · 19 Usta kazancını görür · 20 Kurucu: neden FUWU (genç girişimci vurgusu).

## 10 müşteri reklam metni
1 Teklif toplama, pazarlık etme: fiyat baştan belli. · 2 Ustan yola çıkınca haritada gör. · 3 Kapıdaki kişi doğru kişi: Face ID + kapı kodu. · 4 Ek iş çıkarsa önce sen onaylarsın. · 5 İş bitmeden ödeme yok. · 6 Numaran ustaya görünmez. · 7 Sorununu fotoğrafla göster, Fuwi ustayı bulsun. · 8 Usta gelemezse bir dokunuşla başka usta. · 9 Kozyatağı'nda bugün boş saat var. · 10 Evin işi FUWU'nun işi.

## 10 usta kazanım metni
1 Teklif vermek için para ödeme; iş alınca kazan. · 2 Sahte talep yok: her sipariş gerçek, saati belli. · 3 Takvimin senin: boş saatini aç, müşteri seçsin. · 4 Pilotta komisyon %0. · 5 Müşteri numaran görünmez, mesaj uygulamada. · 6 Haksız puan yok: yalnızca tamamlanan işten yorum. · 7 Başvuru 5 dakika, belgeler telefondan. · 8 Her işte kazancın panelde. · 9 Ek iş çıkarsa uygulamadan öner, onaylansın, yap. · 10 Kozyatağı'ndaki ilk 30 ustadan biri ol.

## 5 landing page değer önerisi
"İyi evin işi FUWU'nun işi." · "Evindeki sorunlara güvenilir çözüm." · "Usta aramakla uğraşma, FUWU'yu aç." · "Sorununu göster, uygun ustayı bul." · "Emeğinle kazan, teklif vermek için ödeme yapma."

## 5 e-posta onboarding akışı (gönderim yalnızca açık izinle)
1 Hoş geldin (müşteri): nasıl çalışır, ilk sipariş adımları. · 2 Hoş geldin (usta): takvim, Face ID kurulumu, ilk iş nasıl gelir. · 3 Sipariş sonrası: puanla, aynı ustayı yeniden al. · 4 Usta yayına alındı: profilini paylaş, QR. · 5 30 gün pasif: Kozyatağı'nda yeni ustalar/hizmetler.

## Site yönetimi iş birliği metni (özet)
"Sitenizdeki daireler için belgeyle doğrulanmış, sabit fiyatlı usta hizmeti; kapıda Face ID ve kapı koduyla güvenli giriş; yönetim için ortak alan bakımında öncelikli randevu. Sakinlere duyuru için QR ve kısa metin veriyoruz; kimseye izinsiz mesaj gitmez."

## Marka dili rehberi
Sen dili, kısa cümle, nokta atışı; vaat değil mekanizma ("kapı kodu", "önce onay"); sahte müşteri/başarı hikâyesi yok; "garanti" kelimesi hukuki metin olmadan kullanılmaz; renk/ikon: mevcut tasarım sistemi (`design-system/fuwu/MASTER.md`).

## Bütçe senaryoları (reklam başlamadan)
| Senaryo | Aylık | Kanal | Beklenti (hipotez) |
|---|---|---|---|
| 0 | 0 ₺ | saha + organik + site yönetimleri | 30 usta, 100 kayıt mümkün; yavaş |
| 1 | 5.000 ₺ | Instagram/TikTok yerel hedefli | +kayıt; CAC ölçülür (`ad_spend` kurucu paneline girilir) |
| 2 | 15.000 ₺ | + Google Arama "kozyatağı elektrikçi" | yalnızca arz yeterliyse |
Reklam harcaması kurucu onayı olmadan başlatılmaz.
