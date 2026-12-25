# Ekip (çırak / kalfa), çoklu Face ID ve usta tarafı — 26 Aralık 2026

Kurucunun isteği: "Usta birden fazla Face ID tanımlasın, çırağını ekleyebilsin; Usta ol / Face ID / canlı konum / sohbet / usta paneli iyi olsun; global ve yerel uygulamalara bak."

## 1. Durum tespiti (koddan doğrulandı)

| Özellik | Durum | Nerede |
|---|---|---|
| Usta birden fazla telefon (passkey) kaydeder | **Production Ready** — usta 10, ekip üyesi 3, usta başına toplam 30 cihaz | `src/services/trust/passkeys.ts` (`registrationOptions`) |
| Usta çırak/kalfa davet eder (72 saat, tek kullanımlık, SHA-256 özet) | **Production Ready** | `src/services/trust/team.ts`, `provider_team_members` |
| Çırak kendi hesabıyla katılır, kendi Face ID'sini kaydeder | **Production Ready** | `/ekip`, `ProviderPasskeys crew` |
| Usta işi çırağa atar; kapıda yalnızca atanan kişinin yüzü kabul edilir | **Production Ready** | `assignCrew`, `passkeys.ts` (`actor.memberId !== memberId ⇒ transition_forbidden`) |
| Çırak canlı konum ve sohbette "usta tarafı" olur | **Production Ready** | `fuwu_private.presence_side` → `is_order_crew` |
| Çırak ücret / hak ediş / müşteri kimliği görmez | **Production Ready** | `crew_order_view` (komisyon, brüt, idempotency, customer_id çıkarılır) |
| "Usta ol" Fuwi akışı modelsiz çalışır (giriş → onay → belgeler → Face ID) | **Production Ready** — canlıda 26 Aralık doğrulandı (`/?fuwi=usta`) | `FuwiEntry` (`usta-*` adımları), `e2e/fuwi-usta-onboarding.spec.ts` |
| **Ekip akışının testi** | **Eksikti** → bu PR'da eklendi | aşağıda |
| **Ekip/Face ID'nin panelde görünürlüğü** | Profil sayfasının en altındaydı → kendi sayfası oldu | `/provider-dashboard/team` |
| **Müşteriye "kim gelecek" bildirimi** | Yoktu → eklendi | `notifyCrewAssigned` |
| **Sipariş listelerinde atanan kişi** | Yoktu → eklendi | `OrderList` (`detail.crew`) |

## 2. Bu PR'da yapılanlar

1. **`/provider-dashboard/team` — "Ekip ve Face ID" sayfası.** Telefon kaydı + ekip yönetimi + 4 adımlık "nasıl işler". Panel menüsüne eklendi; profil sayfasında bağlantı kartı kaldı. Eski `profile#face-id` / `profile#ekip` bağlantıları yeni sayfaya taşındı (LaunchReadyCard, OrderView, CrewAssign, `/ekip` yönlendirmesi).
2. **Bildirimler.** Atama değişince müşteriye "Bu işe kim gelecek?" (ad + "Face ID ile doğrulanır"), atama kaldırılınca "Gelecek kişi değişti"; ekip üyesine "Sana iş atandı" (saat var, tutar/adres/müşteri adı yok). Aynı kişiye tekrar atama bildirim üretmez.
3. **Sipariş kartları.** Usta listesinde "Bu işe Ali gidecek", müşteri listesinde "Gelecek kişi: Ali" (yalnızca CONFIRMED / ON_THE_WAY / IN_PROGRESS).
4. **Testler.**
   - `scripts/trust-db-checks.mjs` — ekip bloğu: tablolar istemciye kapalı; kişi aynı anda tek ekipte; atanmamış/yabancı/çıkarılmış üye hiçbir şey görmez; çırak görünümü para ve müşteri kimliği taşımaz; çırak sohbet ve konumda usta tarafıdır; müşteri adı ve Face ID hazırlığını görür. **PASS (yerel: 123 migration, 87 kontrol).**
   - `tests/unit/crew-push.test.ts` — bildirim metinleri, yol eşlemesi, ad temizleme, davet özeti. **PASS (6).**
   - `e2e/crew-team.spec.ts` — gerçek WebAuthn ile uçtan uca: davet → katılım → çırağın Face ID'si → atama → bildirimler → müşteri görür → çırak yola çıkar ve kapıda kendi anahtarıyla doğrular → kod → IN_PROGRESS → atama kilitlenir. **CI'da (izole yerel Supabase) koşar; yerelde Supabase olmadığı için burada çalıştırılmadı (BLOCKED lokal, CI sonucu PR'da).**
   - `e2e/responsive-accessibility.spec.ts` — `/provider-dashboard/team` eklendi.

## 3. Araştırma: global ve yerel uygulamalardan alınan kalıplar

| Uygulama | Kalıp | FUWU'da karşılığı |
|---|---|---|
| **Taskrabbit — Teams** ([Teams](https://delivery-help.taskrabbit.com/hc/en-us/articles/8128718242701), [Assistant ekleme](https://delivery-help.taskrabbit.com/hc/en-us/articles/360010338511), [Teams Policy](https://support.taskrabbit.com/hc/articles/38656298888205)) | Lider + asistan; asistan **yalnızca liderin verdiği benzersiz bağlantıyla** kaydolur; her asistan kimlik politikasına uyar; bir işe **tek** asistan gider; asistana platform ödeme yapmaz | Davet bağlantısı (tek kullanımlık, 72 sa), üye kendi Face ID'si, sipariş başına tek atama, ücret ekip üyesine kapalı |
| **Uber — Real-Time ID Check** ([mühendislik yazısı](https://www.uber.com/us/en/blog/real-time-id-check/), [duyuru](https://www.uber.com/us/en/newsroom/securityselfies/)) | Hesabı açanın **o an** aracı süren kişi olduğunu doğrulama; sürüş sırasında istenmez; düşük ışık için açık arayüz; eşleşmezse hesap geçici kilit | Yola çıkmadan ve kapıda Face ID (cihaz anahtarı), atanan kişi dışındakiler reddedilir; e‑posta yedek yolu (niyet + oturum) |
| **Urban Company Partner** ([uygulama sayfası](https://similarweb.com/app/google/com.urbanclap.provider/vs/com.mobile.justmop), [Partner Enablement](https://investorrelations.urbancompany.com/announcements-and-highlights/service-partner-enablement)) | Uygulama içi sohbet + arama, eğitim merkezi, partner güvenliği programı | Maskeli sohbet (`redact_contact`), tek dokunuş arama, Fuwi usta rehberi |
| **Martı TAG Sürücü** ([App Store](https://apps.apple.com/app/id1576886405), [şikâyetler](https://www.sikayetvar.com/marti/selfie)) | Selfie/kimlik doğrulama zorunlu; en sık şikâyet "hatalı selfie → açıklamasız askı" | Reddin nedeni ekranda yazar; e‑posta kodu yedek yol; admin risk sinyali (sahte konum) akışı durdurmaz |
| **Armut** ([Betterteam özeti](https://www.betterteam.com/tr/armut)) | Teklif + anlık mesajlaşma + 2.000 TL garanti | Fiyat baştan belli; sohbet; garanti kurumsal yapı sonrası (REMAINING_BLOCKERS) |

Alınmayan kalıplar (bilinçli): Uber'in **rastgele** yeniden selfie istemesi (iş sırasında dikkat dağıtır; FUWU zaten her iş başlangıcında doğrular), Taskrabbit'in asistanı uygulamadan tamamen dışlaması (FUWU'da çırak kendi işini ve sohbeti görür, parayı görmez).

## 4. Doğrulama özeti

| Kapı | Sonuç |
|---|---|
| `typecheck`, `check:lint` | PASS (1 eski uyarı: `fuwi-usta-modu.test.ts` kullanılmayan değişken, bu PR'dan değil) |
| `test:unit` 75 dosya / 563 | PASS |
| `test:security` 24 / 178 | PASS |
| `test:mock` 77 | PASS |
| migration zinciri + trust-db-checks | PASS (123 migration, 87 kontrol) |
| `check:build` | PASS (`/provider-dashboard/team` derlendi) |
| `test:quality`, `test:e2e` | CI'da koşar (yerelde tarayıcı/Supabase yok) → sonuç PR'da |
| Canlı: `/?fuwi=usta` modelsiz akış | PASS (26 Aralık, giriş yönlendirmesi doğru) |

## 5. Kalan (kurucu kararı / sonraki adım)

- Çırağa **kimlik belgesi** şartı (Taskrabbit: her asistan kimlik politikasına uyar). Bugün çırak yalnızca ad + hesap + Face ID; belge istenmiyor. Karar: pilotta usta sorumlu; ölçek büyüyünce `provider_documents` ile çırağa da kimlik.
- Migration gerekmedi; yeni `SECURITY DEFINER` fonksiyon yok.
