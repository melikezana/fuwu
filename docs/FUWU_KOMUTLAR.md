# FUWU komut seti — ürün, tasarım, geliştirme, QA, mağaza, lansman

Bu dosya FUWU'da yapay zekâ ajanına verilen komutların tek listesidir. Her komut `.claude/skills/<ad>/SKILL.md` içinde yaşar; Claude Code'da `/<ad>` ile, sohbette adıyla çağrılır. Genel "uygulama yap / tasarla / pazarla" kalıpları FUWU'nun gerçek yığınına, pilot kurallarına ve kanıt disiplinine göre yeniden yazıldı.

Kaynaklar: @nirowfx "8 Claude Prompts to Build a Mobile App" karuseli ve 20 maddelik parlatma listesi (28 Aralık 2026, WhatsApp ekran görüntüleri); Expo ile mağazaya gönderme adımları (aynı paylaşım); [Product-to-Prod](https://github.com/naderelewa/Product-to-Prod) (kanıt etiketleri, kapılı akış, salt-okunur sürüm doğrulama); kurucunun 28 Aralık mobil brief'i.

## Sabitler (her komutta geçerli)
- Yığın: Next.js 16 / Vercel, Supabase (RLS, pg_cron), Expo SDK 58 (`mobil-uygulama` dalı), Sentry, iyzico sandbox (canlı kapalı). Yığın değişimi önerilmez.
- Pilot: Kozyatağı; nakit/IBAN; komisyon ve hizmet bedeli 0; sahte usta/yorum/fiyat yok.
- Kurucu onayı: prod DB, gerçek veri silme, canlı ödeme, ücretli servis, `main` birleştirme, yayın, mağaza, finansal karar.
- Kimlik: lacivert, turuncu, kırık beyaz; yalnızca mevcut renk belirteçleri; Türkçe metin.
- Şifre/anahtar sohbette istenmez; kurucu kendisi girer.
- Rapor: önce sonuç; PASS / FAIL / BLOCKED / N/A; test edilmeyen "çalışıyor" yazılmaz.

## Kanıt etiketleri
Her iddia etiketlenir; etiketsiz iddia yazılmaz.

| Etiket | Anlamı | Zorunlu ek |
|---|---|---|
| `[BULUNDU: yol/bağlantı]` | Kodda, belgede ya da dış kaynakta görüldü | Bakılacak yer |
| `[ÇIKARIM]` | Bulunanlardan mantıkla türetildi | Dayanak satırı |
| `[KURGU]` | Örnek/şablon olarak uyduruldu, veri değil | "örnek" ibaresi |
| `[ONAY-GEREKLİ]` | Kurucunun karar vermesi gerekir | Soru cümlesi |
| `[HİPOTEZ]` | Ölçülecek varsayım | Nasıl ölçüleceği |

## Komutlar

| Komut | Ne zaman | Eski alışkanlık | Çıktı |
|---|---|---|---|
| `fuwu-pm-baslat` | Belirsiz istek | "bir şey yapalım" | Kilitli bağlam + yönlendirme |
| `fuwu-fikir-dogrula` | Özellik/segment/bölge fikri | "bu fikir iyi mi?" | RICE + P0–P3 + ilk ölçüm |
| `fuwu-ekran-blueprint` | Rakip ekran görüntüsü | "bunu nasıl kopyalarım?" | `docs/specs/<slug>.md` |
| `fuwu-ekran-tasarim` | Yeni ekran | "uygulamamı tasarla" | Durumlu, erişilebilir ekran tasarımı |
| `fuwu-mimari-karar` | Teknik karar | "neyle yapmalıyım?" | `docs/adr/ADR-*.md` |
| `fuwu-ozellik-gelistir` | Kod yazılacak | "bana uygulama yap" | Dal + testler + PR |
| `fuwu-qa-mobil` | Mobil hata avı, yayın hazırlığı | "hataları bul" | `docs/audit/MOBIL_QA_*.md` + yayın listesi |
| `fuwu-20-detay` | Parlatma turu | — | 20 madde tablosu + PR |
| `fuwu-magaza-aso` | Mağaza metni | "açıklama yaz" | `docs/STORE_SUBMISSION.md` |
| `fuwu-magaza-yayin` | Build + submit + OTA | — | TestFlight / iç test, yedek dalı |
| `fuwu-surum-dogrula` | Yayın sonrası | — | Senaryo tablosu, salt-okunur |
| `fuwu-lansman-90` | Pilot planı | "nasıl kullanıcı bulurum?" | 3 fazlı kapılı plan |

Mevcut komutlar aynen kalır: `fuwu-audit`, `fuwu-launch-check`, `fuwu-market-research`, `fuwu-release`, `fuwu-security-review`, `fuwu-test-all`, `fuwu-ui-review`.

## Kopyala-yapıştır örnekleri

**Fikir**
> `fuwu-fikir-dogrula`: Çırağa da kimlik belgesi şartı getirelim mi? Pilotta usta sorumlu; Taskrabbit her asistandan kimlik istiyor.

**Rakip ekranı**
> `fuwu-ekran-blueprint`: Ekteki Urban Company "partner geliyor" ekranını FUWU sipariş sayfasına uyarlayalım; kopya değil, bizim kapı kodu ve Face ID mantığıyla.

**Ekran**
> `fuwu-ekran-tasarim`: Çırağın "Bugün işlerim" ekranı (Expo + web). Ücret görünmez; adres, saat, müşteri adı, "Yola çıktım" ve Face ID.

**Mimari**
> `fuwu-mimari-karar`: Sohbet mesajlarını Supabase Realtime ile mi, 5 sn'de bir sorguyla mı canlı tutalım?

**Geliştirme**
> `fuwu-ozellik-gelistir`: `docs/specs/cirak-bugun.md` şartnamesini uygula; önce en küçük çalışan parça.

**Mobil QA (kurucu brief'i)**
> `fuwu-qa-mobil`: Kıdemli mobil mühendis + QA olarak FUWU'nun iOS/Android deneyimini denetle. Depo, bağımlılıklar, rotalar, şema, kimlik doğrulama ve UI'yı incele; çalışan ve yarım akışları ayır. Müşteri ve usta akışlarını test et. Gerçek sonuçları ve doğrulanmamış davranışı ayrı yaz; kanıtsız "çalışıyor" deme. Teslim: değişiklikler, test sonuçları, kalan riskler, iOS/Android yayın hazırlık listesi.

**Parlatma**
> `fuwu-20-detay`: Sipariş sayfasını (`/orders/[id]` ve Expo `siparis/[id]`) 20 detay için kontrol et; eksikleri ekle, değişenleri yaz.

**Mağaza**
> `fuwu-magaza-aso`: Mağaza metinlerini güncelle; "Ekip ve Face ID" ve acil iş sayacı eklendi.
> `fuwu-magaza-yayin`: 1.0.1 için iOS ve Android production build al, TestFlight ve iç teste gönder. Girişleri ben yapacağım.

**Yayın sonrası**
> `fuwu-surum-dogrula`: Bugünkü yayını `docs/release/SURUM_2026-12-26.md` senaryolarıyla salt-okunur doğrula.

**Lansman**
> `fuwu-lansman-90`: Ocak–Mart için 90 günlük pilot planı; ücretli reklam yok, Instagram ve usta tavsiyesi ağırlıklı.

## Uyarlamada bilinçli değişiklikler
- "Tech stack seç" → yığın sabit; ADR yalnızca yığın içinde seçenek karşılaştırır.
- "Screenshot'tan kopyala" → kalıp alınır, marka/metin/görsel alınmaz; her zaman FUWU'nun kapı kodu, Face ID, kapıda ödeme mantığına bağlanır.
- 20 detaydan komut menüsü, kısayol ipucu ve güvenli üçgen yalnızca admin paneline; müşteri/usta ekranlarında yok.
- "Build this for the App Store and submit it" tek cümlesi → kurucu onayı ve kurucunun kendi girişleri olmadan build/submit yok; "gönderildi" ile "yayımlandı" ayrı.
- Product-to-Prod'un İngilizce etiketleri Türkçeleştirildi; sha256 mühür ve telemetri alınmadı (bu depoda CI ve PR kayıt yerine geçer).
