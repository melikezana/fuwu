# Usta AI çalışanı: durum ve sıradaki işler (30 Aralık 2026)

Şartname: "FUWU — Vertical AI Workforce" (17 bölüm). Bu belge şartnamenin 16. bölümündeki ilk iki adımı
(mevcut kodu incele, çalışanı ve eksiği listele) ve bu dalda (`usta-sekreter`) yapılan işi kaydeder.

Etiketler: **BULUNDU** = kodda var (bu çalışmada yeniden yazılmadı). **YENİ** = bu dalda eklendi.
**EKSİK** = kodda yok. "Bulundu" demek "canlıda doğrulandı" demek değildir; bu çalışmada canlı ortam,
gerçek model, gerçek telefon ya da gerçek cihaz testi yapılmadı.

## 1. Rakip ürün incelemesi

Yalnızca herkese açık sayfalardan okunanlar. Okunamayan sayfalar için varsayım yazılmadı.

| Kaynak | Erişim | Okunan |
|---|---|---|
| https://www.avoca.ai/inbound/home-services | 30.12.2026 | Her çağrıyı karşılar, randevuyu takvime yazar, rezervasyon öncesi eleme soruları sorar, işletmenin adıyla konuşur, ekip kapasitesine bakıp fazla rezervasyon yapmaz, acil çağrıyı kurala göre nöbetçiye bildirir, çağrı notunu randevuya ekler. Genel bir "insana aktarma" akışı sayfada anlatılmıyor. |
| https://www.probook.ai/platform | 30.12.2026 | İşe en uygun teknisyeni geçmiş veriden atar, iptal ve acil durumda takvimi yeniden dizer, insan yalnızca istisnaya bakar, müşteriye varış saati ve gecikme bildirimi gider, müşterinin iptal/erteleme cevabı teknisyene iletilir. Teklif takibi ve tekrarlayan hizmet bu sayfada geçmiyor. |
| https://a16z.com/announcement/investing-in-probook/ | 29.12.2026 (saklanan kopya) | Tez: dikey yapay zekâda kazanan, işin en merkezî kararını (iş dağıtımı) sahiplenip dışarı doğru büyür. Çoğu rakip çağrı karşılamada yığıldı. |
| avoca.ai ana sayfa, /coach, /speed-to-lead, sequoiacap.com/companies/probook, ycombinator.com/companies/avoca | Okunmadı | Bu çalışmada açılmadı. |

FUWU için çıkarım: Bu şirketler 20-50 kişilik servis firmalarına yazılım satıyor. FUWU'nun ustası çoğunlukla
tek kişi ve müşteri işi zaten FUWU'dan geliyor. Bu yüzden ilk değer "telefonu kim açacak" değil,
"ustanın bugün neye bakacağını kim söyleyecek" sorusunda. Bu dalda yapılan iş oradan başlıyor.

## 2. Şartname bölümlerine göre durum

| # | Bölüm | Durum | Not |
|---|---|---|---|
| 2 | Her ustaya özel AI çalışan | **YENİ** (okuma) / **EKSİK** (işlem) | Sekreter kartı ve "Fuwi'ye sor" eklendi; ayrıntı aşağıda. Onaylı işlem (takvim, teklif, atama) yok, ekrana yönlendiriyor. |
| 3 | AI telefon karşılama | **EKSİK** | Sesle yazdırma var (`/api/ai-assistant/transcribe`, `useSpeechDictation`). Telefon hattı, sesli görüşme ve ses sağlayıcı karşılaştırması yok. Numara ve sağlayıcı ücretli servis; kurucu kararı gerekir. |
| 4 | Akıllı iş dağıtımı | **BULUNDU** (kısmi) | Müşteri tarafında eşleştirme ve sıralama var (`lib/ai/assistant-match.ts`, gerekçe metinleriyle). Yol süresi tahmini ve ustaya "bu iş neden sana önerildi" açıklaması yok. |
| 5 | Usta + çırak + çoklu ekip | **BULUNDU** (kısmi) | Davetle ekip, ayrı hesapla giriş, işe kişi atama, cihaz onayı var (`services/trust/team.ts`). Rol ayrımı (ikinci usta / çırak / yardımcı), mesleki yeterlilik kaydı ve ekip değişince müşteri onayı yok. |
| 6 | AI teklif asistanı | **EKSİK** | İş sırasında ek iş önerisi ve müşteri onayı var; serbest metinden teklif taslağı yok. |
| 7 | Müşteri AI asistanı | **BULUNDU** | `/api/ai-assistant/analyze`: doğal dil, fotoğraf, güvenlik yönlendirmesi, usta önerisi, kural tabanlı yedek. |
| 8 | Usta için iş geliştirme | **BULUNDU** (kısmi) | Kazanç, kalite kartı, iş özeti var. Boş saate uygun açık iş önerisi ve tekrar gelen müşteri görünümü yok. |
| 9 | Müşteriye geri dönüş | **BULUNDU** (kısmi) | Randevu hatırlatma zamanlayıcısı var (`/api/cron/order-reminders`). Hizmet sonrası "sorun sürüyor mu" akışı incelenmedi. |
| 10 | Ev bakım asistanı | **BULUNDU** (kısmi) | Bakım hatırlatma tablosu ve zamanlayıcısı var. Cihaz envanteri ekranı incelenmedi. |
| 11 | AI bilgi tabanı | **BULUNDU** | `lib/ai/knowledge/*` ve `docs/ai/SOURCE_REGISTRY.md`. Şartnamedeki yeni kaynak listesi bu çalışmada eklenmedi. |
| 12 | Model ve araç mimarisi | **BULUNDU** | Sağlayıcıdan bağımsız kapı (`lib/ai/model-gateway.ts`), bütçe, devre kesici, kullanım kaydı. Usta asistanı için izinli araç listesi bu dalda tanımlandı. |
| 13 | Mobil arayüz | **EKSİK** (bu dal için) | Kart web panelinde. Expo uygulamasındaki karşılığı yazılmadı. |
| 14 | Güvenlik ve veri tabanı | **BULUNDU** + **YENİ** test | Yeni uç için yetki, köken, veri sızıntısı ve talimat enjeksiyonu testleri eklendi. Genel RLS denetimi bu çalışmada yeniden yapılmadı. |
| 15 | Test ve ölçüm | **BULUNDU** (kısmi) | Depoda 74 asistan senaryosu ve 325 satırlık veri kümesi var. Usta asistanı için 21 yeni deterministik test eklendi; gerçek modelle ölçüm yapılmadı (bu dalda model çağrısı yok). |

## 3. Bu dalda eklenen

**Sekreter kartı** (`src/lib/providers/secretary.ts`, `src/components/dashboard/FuwiSecretary.tsx`):
usta panelinin üstünde, öncelik sırasıyla en fazla dört not. Geciken iş, cevap bekleyen müşteri, iki saat
içindeki iş, bugün, yarın, yanıtsız değerlendirme.

**Fuwi'ye sor** (`src/lib/providers/assistant.ts`, `src/app/api/provider/assistant/route.ts`,
`src/components/dashboard/FuwiAsk.tsx`): usta kendi cümlesiyle sorar, cevap kendi kayıtlarından gelir.

| Usta cümlesi (şartname) | Araç | Ne yapar |
|---|---|---|
| "Bugün kaç işim var?" | `schedule` (bugün) | Açık siparişlerden İstanbul gününe göre sayar, saat sırasıyla listeler. |
| "Kadıköy'deki işlerimi sırala." | `schedule` (ilçe) | İlçeye göre süzer. |
| "Geç kalan randevuları göster." | `overdue` | Bitiş saati geçmiş açık işler. |
| "Bu ay ne kadar kazandım?" | `earnings_month` | Bu ay tamamlanan siparişlerin hak ediş ve komisyon toplamı. |
| "İptal edilen işleri listele." | `cancelled` | Son 30 günün iptalleri. |
| "Yarın öğleden sonra boşum." / "Yarın hangi saatlerde boşum?" | `free_hours` | Çalışma saatinden o günün randevularını çıkarır, boş aralıkları söyler. "Boşum" izin değil uygunluktur; takvim değişmez. |
| "Cuma izinliyim." / "2 Ocak çalışmıyorum." | `time_off` (taslak) | Günü okur, önizleme gösterir. Usta onaylarsa ayrı uç kaydeder. |
| "Bu müşteri için teklif hazırla." | yönlendirme | Teklif hazırlamaz, sipariş ekranını gösterir. |
| "Çırağımı uygun işe ata." | yönlendirme | Atama yapmaz, sipariş ekranını gösterir. |

Tasarım kararları:

- Model çağrısı yok. Niyet kuralla çözülür, cevap yalnızca okunan kayıttan kurulur. Kayıt yoksa "yok" der.
- Hiçbir araç veri yazmaz. Yazma gerektiren üç cümle bilerek yönlendirmede bırakıldı; bunlar önizleme ve
  onay ekranı gerektirir (şartname 2. bölüm) ve ayrı dilimde yapılmalı.
- Usta kimliği istemciden alınmaz. Sorgular kullanıcının kendi oturumuyla yapılır.
- Sipariş sorgusu adres, müşteri kimliği ve not sütunlarını istemez.
- Soru metni saklanmaz ve günlüğe yazılmaz.
- Migration yok, yeni servis yok, yeni maliyet yok.

### Onaylı ilk işlem: izin günü (kurucu kararı, seçenek 1)

`partner_save_calendar` takvimin tamamını yeniden yazar ve profili yayın incelemesine düşürür
(`provider_is_published` yalnızca `approved` durumunu yayında sayar). Bu, tek bir izin günü için ustayı
müşterilerden gizlerdi. Bu yüzden dar bir işlev eklendi:

- Migration `20261230100000_partner_time_off_days.sql`: `partner_add_time_off(uuid,jsonb)`. Yalnızca gün ekler;
  saatlere ve yayın incelemesine dokunmaz. Yalnızca profil sahibi çağırır (yönetici dahil başkası reddedilir),
  çağrı başına 1-7 gün, bugünden 60 gün ileri, toplam 100 gün, dakikada 20 çağrı, denetim kaydı yazar.
  `docs/security/security-definer-matrix.json` içine kaydedildi.
- `POST /api/provider/assistant` izin cümlesinde yalnızca taslak döner; kayıt işlevini çağırmaz.
- `POST /api/provider/assistant/confirm` taslağa güvenmez: işlem türünü, gün biçimini, sayısını ve aralığını
  yeniden doğrular, usta kimliğini oturumdan alır.
- Önizleme o gün randevu varsa uyarır: izin mevcut randevuyu iptal etmez.
- Saat aralığı ("13-16 kapalıyım") kapatılamaz; takvim tam gün izin tutuyor. Fuwi bunu açıkça söyler ve tam günü önerir.

Çalışma saati değişikliği eskisi gibi incelemeye girer. Bu migration canlı veritabanına uygulanmadı;
uygulama kurucu onayıyla, yayın akışında yapılır.

## 3b. İkinci şartname ("AI Training & Intelligent Workforce") ile eşleşme

| Şartname bölümü | Durum |
|---|---|
| 7. AI Usta Asistanı | Kısmen tamamlandı. Karşılanan sorular: bugünkü işler, yarın boş saatler, bu ay kazanç, geciken randevular. Karşılanmayan: bekleyen teklifler (teklif akışı yok), çırakla planlama (yönlendirme). Araç adları: `schedule`≈get_my_schedule, `earnings_month`≈get_my_earnings; `get_my_quotes`, `get_my_team`, `find_eligible_jobs` yok. |
| 2. Akademik ve teknik kaynaklar | Yapılmadı. Bu çalışmada Harvard, MIT, Anthropic, OpenAI, Google OR-Tools, Qwen, Datawhale, RUC, MYK, KVKK, ESCO, EPA, Supabase, RAGAS, OWASP sayfaları okunmadı; kaynak kaydı eklenmedi. |
| 5. RAG / pgvector, Qwen3 karşılaştırması | Yapılmadı. Embedding sağlayıcısı ücretli servis ya da yeni altyapı demek; kurucu kararı. Bilgi tabanı bugün kural tabanlı arama kullanıyor. |
| 6. AI Müşteri Asistanı | Önceden vardı; bu dalda değiştirilmedi, yeniden ölçülmedi. |
| 8. Akıllı ekip eşleştirme | Yapılmadı. Rol sütunu migration ister; çırak koşulları hukuki görüş ister. |
| 9. AI Teklif Asistanı | Yapılmadı. |
| 13. 200 değerlendirme örneği | Yapılmadı. Depoda 74 senaryo ve 325 satır var; dört özelliğe 50'şer dağılım ve bağımsız test ayrımı kontrol edilmedi. |

## 4. Doğrulama

Sonuçlar için PR açıklamasına bakın; bu belgeye çalıştırılmamış test PASS diye yazılmadı.
Tarayıcıda gerçek usta hesabıyla ve telefonda görsel doğrulama **yapılmadı**.

## 5. Sıradaki dilimler ve kurucu kararı gerekenler

1. **Saat aralığı kapatma** ("13-16 kapalıyım"): yeni tablo ve randevu saatlerini hesaplayan işlevde değişiklik ister.
2. **Teklif taslağı** (bölüm 6): tutarı usta girer, eksik tutar boş kalır, usta onaylamadan gitmez.
   Müşteriye teklif gönderme yeni bir sipariş akışıdır; ürün kararı gerekir.
3. **Müşteriye cevap taslağı**: model kullanır. Ücretli servis kullanımı kurucu kararı.
4. **Ekip rolleri** (bölüm 5): rol sütunu migration ister. Çırak ataması için yaş ve gözetim koşulları
   hukuki konu; avukat görüşü alınmadan kural yazılmamalı.
5. **Sesli karşılama** (bölüm 3): numara, ses sağlayıcı ve KVKK aydınlatması gerekir. Hepsi kurucu kararı
   ve maliyet kalemi. Önce yazılı akış ölçülmeli.
6. **Mobil** (bölüm 13): kartın Expo uygulamasındaki karşılığı (`mobil-uygulama` dalı).

## 6. 1 Ocak 2027: iki ayrı asistan ve canlı ölçüme göre düzeltmeler

Canlı `ai_usage` kaydı (son 30 gün, 13 çağrı): model çalışıyor (OpenAI), ama istek başına ortalama 6.400 girdi
jetonu gidiyordu, ortalama yanıt 5,2 saniyeydi ve beş istekten sonra dakikalık jeton sınırı (429) doluyor,
Fuwi kural tabanlı yedeğe düşüyordu. Neden: 13 bin karakterlik FUWU bilgi bölümü her mesaja ekleniyordu.

| Asistan | Özellik adı | Model ne yapar | Sınır |
|---|---|---|---|
| Müşteri (Fuwi) | `fuwi` | Sorunu anlar, kategori ve aciliyet belirler | Yanıt sunucuda kısaltılır; usta ve fiyat katalogdan gelir |
| Usta | `usta-asistan` | Yalnızca izinli araçlardan birini seçer | Cevap yazmaz, veri görmez; tarih cümleden sunucuda okunur; yazma aracı yok |

Yapılanlar:

- Modele giden bilgi mesaja göre seçiliyor: eşleşen en fazla üç FUWU kuralı ve yalnızca ilgili kategorinin uzman
  notları. Talimat uzunluğu yaklaşık yarıya indi (birim testiyle sabitlendi). Gerçek jeton ve süre kazancı canlıda
  `ai_usage` üzerinden ölçülmeli; bu çalışmada ölçülmedi.
- Müşteri: "usta bul" artık önce ilçe sormuyor; altı dokunmalık iş seçeneği gösteriyor.
- Usta: kurallar önce çalışır (anında, ücretsiz). Anlaşılmayan cümle maskelenip modele gider; model araç seçer,
  cevap yine ustanın kendi kaydından kurulur. Enjeksiyon şüphesinde model çağrılmaz.
- Usta sorusu artık bazı durumlarda model sağlayıcısına gidiyor. KVKK aydınlatma metninde yapay zekâ işleme
  kapsamının usta sorularını da içerdiği avukatla doğrulanmalı.

## 7. Pazar taraması ve müşteri asistanı (1 Ocak 2027)

Yalnızca arama sonucunda okunan açık kaynaklar. Rakamlar kaynağın kendi beyanıdır; FUWU verisi değildir.

| Kaynak | Okunan | FUWU'daki karşılığı |
|---|---|---|
| Angi basın duyuruları (Mart ve Kasım 2026) | Ev sahibi işi kendi cümlesiyle anlatıyor, asistan bunu ustanın anlayacağı talebe çeviriyor; asistanı kullananlar yaklaşık üç kat fazla teklif istiyor | **BULUNDU**: Fuwi + ustaya iş özeti (`services/ai/order-assist.ts`) |
| Thumbtack duyurusu (Nisan 2026) | Aramanın yerini sorunu teşhis eden asistan alıyor | **BULUNDU**: ana sayfadaki Fuwi |
| Urban Company (Hindistan) | Ustalar için ekranı sesle değiştiren asistan | **YENİ**: "Fuwi'ye sor" kutusunda mikrofon (iki tarafta) |
| Invoca ev hizmetleri raporu (Temmuz 2026) | Gelen aramaların %52'sine insan cevap veriyor | **BULUNDU** (kısmi): sekreter kartı "cevap bekleyen müşteri" notu, sohbette hazır yanıtlar |
| Armut (Ekim 2026) | 14 ülke, 50 milyon talep; model teklif toplama | Fark: FUWU'da fiyat baştan belli, teklif beklenmez |

**YENİ: müşterinin "Fuwi'ye sor" kutusu** (`src/lib/fuwi/customer-assistant.ts`, `/api/customer/assistant`).
Araçlar: `when`, `status`, `price`, `change`, `problem`, `find`. Kural tabanlı, model yok, yazma yok.
İptal ve saat değişikliği yapılmaz; sipariş ekranına yönlendirilir. Gerçek siparişle canlıda denenmedi (canlıda sipariş yok).
