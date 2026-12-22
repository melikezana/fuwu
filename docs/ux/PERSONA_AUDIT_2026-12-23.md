# Persona Sürtünme Denetimi — 23 Aralık 2026

Ortam: CI izole Supabase, telefon görünümü 390×844, 62 sayfa (misafir, müşteri, usta, admin), tam yaşam döngüsü
(Fuwi ile usta kaydı → admin onayı → müşteri kaydı → hizmet seçimi → randevu → yola çıkma → kapı kodu → ek iş → iş bitişi →
değerlendirme → usta yanıtı). Ölçümler `e2e/ux-audit.ts` ile her sayfada otomatik toplanır (`FUWU_UX` satırları); görüntüler CI günlüğünde.

## Personalar (veriye dayalı)

**Esnaf amca — usta, 52, Android, büyük parmak, az okur.** Türkiye'de 16–74 yaş internet kullanımı %92,3; en yaygın
uygulama WhatsApp (%90) (TÜİK 2026). Esnafın dijitalleşmesi WhatsApp üzerinden "mikro-platformlaşma" biçiminde ilerliyor
(Çalışma ve Toplum 2026/2; KHAS 2023 mikro KOBİ çalışması). Beklentisi: tanıdık arayüz, büyük düğme, az metin, telefonla
ulaşılabilir biri, parasının ne zaman ve nasıl geleceğinin açık olması.

**Sıradan vatandaş — müşteri, 34, iPhone, acele, güven ister.** Online alışveriş yapanlar erkeklerde %59, kadınlarda %52
(TÜİK 2025). Beklentisi: derdini bir cümleyle anlatmak, fiyatı baştan görmek, kapıya kimin geleceğini bilmek, sürpriz ek ücret
olmaması, sorun olursa birine ulaşabilmek.

## Ölçüm özeti (admin hariç, en sürtünmeli 18 sayfa)

Puan: >350 sözcük +2 · >45 sözcüklü paragraf +2 · küçük dokunma hedefi (en çok +3) · küçük yazı +1 · ilk ekranda düğme yok +2 · >4 ekran +1

| Rol | Sayfa | Sözcük | En uzun paragraf | <40px hedef | <13px yazı | İlk ekranda düğme | Ekran | Puan |
|---|---|---|---|---|---|---|---|---|
| misafir | `/services` | 626 | 18 | 28 | 103 | evet | 8.6 | 7 |
| misafir | `/provider-application` | 383 | 18 | 1 | 9 | hayır | 5.7 | 7 |
| müşteri | `/request` | 626 | 18 | 28 | 103 | evet | 8.6 | 7 |
| müşteri | `/services` | 626 | 18 | 28 | 103 | evet | 8.6 | 7 |
| misafir | `/iletisim` | 89 | 18 | 4 | 5 | hayır | 2.1 | 6 |
| müşteri | `/orders/58065cae-b010-4b6e-b4b3-b48f578b…` | 211 | 14 | 1 | 2 | hayır | 4.3 | 5 |
| misafir | `/` | 111 | 14 | 4 | 17 | evet | 3 | 4 |
| misafir | `/sss` | 87 | 8 | 7 | 1 | — | 2.5 | 4 |
| müşteri | `/sss` | 87 | 8 | 7 | 1 | — | 2.5 | 4 |
| usta | `/orders/58065cae-b010-4b6e-b4b3-b48f578b…` | 204 | 20 | 1 | 3 | hayır | 3.9 | 4 |
| misafir | `/services/e2e-3b6867f0-1827-4162-b6e7-85…` | 152 | 10 | 0 | 10 | hayır | 2.3 | 3 |
| misafir | `/login` | 50 | 12 | 2 | 3 | evet | 1.3 | 3 |
| misafir | `/guven` | 275 | 26 | 2 | 7 | — | 3.9 | 3 |
| müşteri | `/guven` | 275 | 26 | 2 | 7 | — | 3.9 | 3 |
| müşteri | `/hesap-silme` | 263 | 47 | 0 | 1 | — | 2.9 | 3 |
| misafir | `/providers` | 137 | 9 | 1 | 5 | evet | 1.9 | 2 |
| misafir | `/providers/388af0dc-e2b8-47a7-b81e-04d79…` | 180 | 14 | 0 | 20 | evet | 4.4 | 2 |
| müşteri | `/account` | 60 | 7 | 1 | 1 | evet | 1.8 | 2 |

Usta paneli sayfaları ölçümde 6–18 sözcük gösterdi: içerik istemcide yüklenirken iskelet yakalandı (ölçüm artefaktı), ama
bu sırada **"Başvuru bekleniyor"** etiketi görünüyordu — onaylı usta için yanıltıcı bir an. Düzeltildi (aşağıda).

## Bulgular ve yapılanlar

| # | Bulgu | Persona etkisi | Durum |
|---|---|---|---|
| 1 | Hizmetler sayfasında 34 hizmetin çoğu "Henüz satışa açılmadı"; kart düğmesi "Kapsamı İncele" (ölü yol) | Vatandaş: "burada usta yok" deyip çıkar | **Düzeltildi:** satışa açık hizmetler üste; kapalı kartta "Bana usta bul" (Fuwi'ye hizmet adıyla gider) + "Kapsamı incele" |
| 2 | Hizmet kartı başlığı 26px yüksekliğinde bağlantı; 28 küçük hedef | Esnaf amca / büyük parmak: yanlış tıklama | **Düzeltildi:** başlık 44px dokunma alanı |
| 3 | "Sabit kapsam", "Satış durumu" etiketleri 10,5–11px | Az okuyan kullanıcı: görmez | **Düzeltildi:** 12px |
| 4 | Usta paneli yüklenirken "Başvuru bekleniyor" | Esnaf amca: "beni onaylamadılar mı?" güvensizlik | **Düzeltildi:** yüklenirken nötr "Hesap durumu yükleniyor…" |
| 5 | İletişim hızlı bağlantıları 17px yüksekliğinde | Dokunma zorluğu | **Düzeltildi:** 44px satırlar |
| 6 | Hiçbir sayfada telefon ya da WhatsApp bağlantısı yok (tel: 0, wa.me: 0) | Esnaf amca ve vatandaş: "birine ulaşamıyorum" — en büyük güven açığı | **Kurucu kararı:** bir iş hattı / WhatsApp Business numarası verilirse altbilgi, iletişim ve sipariş sayfasına "Ara / WhatsApp" eklenir (kod hazır değil; numara gerekir) |
| 7 | Ana sayfada kategori etiketleri 12,5px; dil çipleri 36px yüksekliğinde | Küçük ama okunur; çipler kenar durumunda | İzlemede (görsel temel değişmesin diye bu turda dokunulmadı) |
| 8 | /provider-application ilk ekranda "Fuwi ile başvur" var (ölçüm `a` etiketini saymadı) | — | Ölçüm iyileştirmesi yapılacak |
| 9 | Sipariş sayfası (müşteri) 4,3 ekran; tamamlanan siparişte düğme yok, normal | — | — |
| 10 | Fuwi modeli canlıda kapalı (OpenAI kredisi) → fotoğraf analizi yok | Vatandaş: "fotoğraf attım, bir şey demedi" | **Kurucu:** bakiye |

## Akış bazında persona notları

**Esnaf amca (usta):** Fuwi ile başvuru akışı 4 soruda bitiyor, SMS yok (telefon ekibimizce aranır) — iyi. Panelde
"Siparişlerim / Takvim / Profilim" alt çubuğu büyük ve net. Yolda konum paylaşımı ve Face ID: cihazda yüz tanıma yoksa
e‑posta koduyla doğrulama var — ama "Face ID" sözcüğü amcaya yabancı; ekranda zaten "yüz doğrulama" açıklaması var. Ek iş
ekleme formu tek ekran, fotoğraf düğmesi büyük. Kazanç sayfası "Deneme ortamı" rozetini açıklıyor. Eksik: birini arayacak numara.

**Sıradan vatandaş (müşteri):** Ana sayfa "Ne lazım?" tek giriş noktası — iyi. Hizmetler sayfasında daha önce ilk 3 kart
"satışa açık değil"di; şimdi açık olanlar önce. Satın alma: paket → saat → adres → kapıda ödeme; sipariş sayfasında
"Siparişin hangi aşamada?" listesi ve kapı kodu anlaşılır. Değerlendirme ve usta yanıtı herkese açık profilde görünüyor.
Eksik: insan desteğine giden görünür bir yol (6. madde).

## Çalıştırılan ama bu turda raporlanmayan

Erişilebilirlik (WCAG 2.1 AA), 14 genişlikte yerleşim, konsol/hidrasyon ve kırık bağlantı kontrolleri ayrı kalite kapısında
(`npm run test:quality`) ve yeşil. Canlı model davranışı (fotoğraf analizi) bu turda BLOCKED (kredi).

## Yeniden koşmak

`E2E_SNAPS=1` ile seri e2e koşusu (CI "Launch verification"); `FUWU_UX` satırları ve `FUWU_SNAP ux_*` görüntüleri günlükten
`scripts/ai/` benzeri bir ayrıştırıcıyla toplanır (bu rapor o çıktıdan üretildi).
