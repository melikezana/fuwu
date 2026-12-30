# Ekip rolleri, yetkinlik ve müşteri onaylı kişi değişimi — rapor (30 Aralık 2026)

Kurucunun "INTELLIGENT PROFESSIONAL NETWORK" komutu (14 bölüm) mevcut FUWU ile karşılaştırıldı. Komutun "Önce" listesindeki beş başlıktan dördü zaten canlıydı; eksik olan **atanan kişi için müşteri onayı** ve **rol/yetkinlik/yaş kuralı** bu PR'da yapıldı. Aşağıda önce envanter, sonra yapılanlar.

## Mevcut sistemde neler vardı (dosya yollarıyla)

| Komut bölümü | Durum | Kanıt |
|---|---|---|
| 1 Usta + çırak + ekip (bireysel hesap, davet, atama, 10 kişi) | VARDI — PR #84/#86; **rol, 18+ beyanı, yetkinlik yoktu** | `src/services/trust/team.ts`, `supabase/migrations/20261208000100_provider_crew.sql`, `/provider-dashboard/team` |
| 2 Çoklu doğrulama; Face ID ≠ kimlik tespiti | VARDI — passkey/WebAuthn (usta 10 cihaz, üye 3), yola çıkış + kapıda doğrulama; yüz veritabanı yok, yüz şablonu saklanmaz; e-posta kodu yedek yolu | `provider_passkeys`, `order_depart_verifications`, `order_start_verifications`, `20261217000100_face_email_fallback.sql` |
| 3 Hizmet öncesi ekip şeffaflığı | KISMEN — müşteri gelecek kişinin adını görüyordu; **onay/ret yoktu** → EKLENDİ | `CrewDecision.tsx`, `commerce_order_crew` |
| 4 Teslim kodu / güvenli ziyaret | VARDI — kapı kodu (yakınlık ≤200 m), bitiş kodu (hash, süre, 5 deneme, kilit, tek kullanım, siparişe özel), atanan kişi kontrolü (başka cihazın onayı geçmez) | `order_completion_codes`, `20261030204829_trust_service_confirmation.sql`, `20261201000100_two_sided_location_verification.sql`, `scripts/crew-db-checks.mjs` |
| 5 AI destekli usta eşleştirme | VARDI — yalnızca `is_active && is_approved`, kategori, ilçe, müsaitlik, gerçek puan; ücretli görünürlük yok; uygun usta yoksa boş liste | `src/lib/ai/provider-tools.ts`, `assistant-match.ts` |
| 6 Usta için: takvim, kazanç, teklif asistanı, ekip | KISMEN — takvim/çakışma (`provider_availability`, slot kilidi), kazanç paneli (`finance`), ek iş teklifi (`order_scope_changes` + müşteri onayı), iş özeti (`job-brief.ts`); boş zaman doldurma ve mesleki gelişim yok | ilgili dosyalar |
| 7 Müşteri için: AI ile bulma, fotoğraf, fiyat şeffaflığı, geliş takibi, bakım takvimi, tekrar çağır, sorun çözümü | VARDI — Fuwi, fotoğraf analizi, "Ne dahil?", ek ücret onayı, durum akışı (canlı konum yalnızca gerçek veri varken), `home-reminder`, `rebook`, onay/itiraz/destek | `FuwiEntry.tsx`, `OrderAssurance.tsx`, `api/cron/order-reminders` |
| 8 AI asistanlarını ayır (müşteri/usta/ekip/destek; sunucu tarafı yetki) | VARDI — müşteri `analyze`, usta `provider-brief`/`job-brief`/`profile-draft`, destek `support-labels`; model SQL çalıştırmaz, ödeme yapamaz, atama yapamaz | `src/lib/ai/*`, `tests/security/*` |
| 9 Bilgi tabanı ve 13 küresel kaynak | VARDI — 22 kaynak kütüğü, inceleme durumu (PR #93) | `knowledge/sources.ts` |
| 10 Veritabanı kavramları | provider_teams→`providers`, team_members→`provider_team_members`, team_invitations→davet alanları aynı tabloda, member_verifications→`provider_passkeys`+`adult_attested_at`, professional_qualifications→`qualified_categories` (EKLENDİ), booking_assignments→`order_crew_assignments`, assignment_change_requests→`customer_decision` alanı (EKLENDİ; değişiklik = yeni atama = yeni onay), booking_events→`order_events`, service_quotes→`order_scope_changes`, service_reviews→`reviews` | migration `20261230100000` |
| 11 Mobil | Web responsive; Expo ekranı ayrı PR (API hazır) | — |
| 12 15 test senaryosu | 1–3 crew e2e; 4–7 bu PR (e2e + unit + DB); 8–9 bitiş kodu testleri; 10 slot kilidi testi; 11 `network` eval sınıfı + çevrimdışı şeridi; 12–15 Fuwi master eval (`unauthorized`, `false_price`, `photo`, `fake_availability`) | `e2e/crew-team.spec.ts`, `tests/unit/crew-eligibility.test.ts`, `scripts/trust-db-checks.mjs`, `tests/ai-eval/*` |

## Bu PR'da eklenenler

**Migration `supabase/migrations/20261230100000_crew_roles_customer_consent.sql`**
- `provider_team_members.role` (`usta|cirak|yardimci`, varsayılan usta), `adult_attested_at`, `qualified_categories text[]`.
- `order_crew_assignments.customer_decision` (`pending|approved|rejected`, varsayılan pending), `customer_decided_at`. Eski atamalar approved sayıldı.
- `is_order_crew`, `crew_my_orders`: yalnızca **approved** atama. `commerce_order_crew`: rol, Face ID hazır, 18+ beyanı, yetkinlik, karar döner.

**Kurallar (`team.ts assignmentEligibility`, saf fonksiyon, birim testli)**
1. 18+ beyanı yoksa kimse tek başına gidemez (reşit olmayan bağımsız iş alamaz; doğum tarihi saklanmaz).
2. Face ID cihazı kayıtlı değilse gidemez (önceden de vardı).
3. Tehlikeli kategoriler (elektrik, tesisat/kombi-gaz, klima & beyaz eşya) rol ne olursa olsun yetkinlik işareti ister (6331 sayılı Kanun ve MYK belgesi zorunluluğu dayanak alındı; hukukçu teyidi önerilir).
4. Çırak / yardımcı yalnızca yetkin işaretli kategoride tek başına gider.

**Müşteri onayı akışı**
- Usta atar → atama *pending*; müşteriye "Bu işe kim gelecek? … onayla ya da reddet" bildirimi.
- Onaysız üye siparişi göremez, listesinde görmez, yola çıkamaz, sohbet/konum yapamaz (DB düzeyinde).
- Müşteri sipariş sayfasında kişiyi (ad, rol, kimlik doğrulaması, mesleki yeterlilik, 18+ beyanı) görür; **Onayla** → üyeye "Sana iş atandı"; **Kabul etmiyorum** → atama silinir, ustaya "kendin git ya da başka üye ata" bildirimi. Değişiklik = yeni atama = yeni onay. Habersiz kişi değişimi imkânsız.
- Onay yalnızca iş başlamadan (CONFIRMED / PROVIDER_ON_THE_WAY, kapı kodu öncesi) verilebilir.

**Arayüz**
- Ekip sayfası: üye başına rol seçimi, "18+ beyanı var/yok", yetkinlik kategorileri (tehlikeliler ⚠).
- Davet kabul sayfası: 18+ beyan kutusu olmadan "Ekibe katıl" kapalı.
- "Bu işe kim gidecek?": uygun olmayan üye seçilemez, nedeni yazılı; "Müşteri onayı bekleniyor / onayladı".
- Müşteri sipariş sayfası: `CrewDecision` paneli.

## Değiştirilen dosyalar
`supabase/migrations/20261230100000_crew_roles_customer_consent.sql`, `src/services/trust/team.ts`, `src/app/api/commerce/orders/[id]/crew/route.ts`, `src/app/api/provider/team/route.ts`, `src/services/notifications/push.ts`, `src/components/commerce/CrewDecision.tsx` (yeni), `CrewAssign.tsx`, `OrderView.tsx`, `src/app/orders/[id]/page.tsx`, `src/components/dashboard/ProviderTeam.tsx`, `JoinTeam.tsx`, `src/styles/commerce.css`, `scripts/trust-db-checks.mjs`, `scripts/crew-db-checks.mjs`, `docs/security/security-definer-matrix.json`, `tests/unit/crew-eligibility.test.ts` (yeni), `e2e/crew-team.spec.ts`.

## Yol üstünde bulunan hata (düzeltildi)
`push.ts orderProviderUsers` Supabase sorgu nesnesinde `.catch()` çağırıyordu; bu metot yok, çağrı TypeError fırlatıyor ve `runLater` sessizce yutuyordu. Sonuç: ustaya (ve ekip üyesine) giden bazı bildirimler — ek iş önerisi, müşteri kararı, fotoğraf izni — hiç yazılmıyordu. Crew e2e'de "kabul etmedi" bildirimi gelmeyince yakalandı. `await` + hata alanı ile düzeltildi; `tests/unit/crew-decision-push.test.ts` sahte istemcide bilerek `.catch` bulundurmayarak hatayı kilitler. Ayrıca onaylanmamış (pending) üye artık usta bildirimlerini almaz.

## Çalıştırılan testler
| Test | Sonuç |
|---|---|
| `tests/unit/crew-eligibility.test.ts` (5), `crew-decision-push.test.ts` (3) | PASS |
| Migration zinciri + DB kontrolleri (125 migration, 88 kontrol; pending üye görünmez, onay sonrası görünür, rol/karar kısıtları) | PASS |
| `npm run typecheck`, `check:lint`, `test:unit` 80/599, `test:security` 27/191, `test:mock` 77, `check:build` | PASS |
| `e2e/crew-team.spec.ts` (18+ kutusu, red → yeniden atama → onay, üye ancak onaydan sonra görür) | CI'da koşar (izole Supabase); sonucu PR'da |
| Gerçek cihazda Face ID | BLOCKED — sanal doğrulayıcı ile; gerçek cihaz testi kurucuda |

## AI hangi verileri kullanıyor?
Değişmedi: Fuwi müşteri metni/fotoğrafı (özel nitelikli veri maskelenir), katalog, onaylı usta/teklif/ilçe/müsaitlik. Ekip rolü ve yetkinlik AI'ya verilmez; atama kararı tamamen sunucu kuralı + müşteri onayıdır.

## Müşteri neyi görüyor?
Gelecek kişinin adı, rolü, kimlik doğrulaması (cihaz Face ID hazır mı), ustasının yetkinlik işareti, 18+ beyanı, karar durumu. Ücret/hak ediş, üyenin kişisel bilgileri, ekip içi veriler görünmez.

## Usta ve çırak yetkileri
- Ana usta: davet, çıkarma, rol/yetkinlik işaretleme, işe atama, takvim, kazanç.
- Üye (usta rolü): onaylı atandığı işi görür, kendi cihazıyla yola çıkar/kapıda doğrular, sohbet ve konum; ücret, müşteri kimliği, iptal yetkisi yok.
- Çırak/yardımcı: aynı, ancak yalnızca yetkin işaretli kategoride tek başına atanabilir; tehlikeli iş yetkinliksiz asla.

## Biyometrik doğrulama için ne uygulandı?
Komutun ayrımıyla birebir: Face ID/parmak izi = cihaz sahibi doğrulaması (WebAuthn passkey), yüz tanıma değil; yüz şablonu veya kimlik fotoğrafı saklanmaz; cihazı olmayan için e-posta kodu yedek yolu; KVKK biyometrik veri rehberi kütükte (`tr-kvkk`), bu PR biyometrik veri işlemez.

## Yayına çıkmadan önce eksik
- Prod migration (kurucu onayıyla `apply_migration`).
- Mobil (Expo) ekranları: rol/yetkinlik, müşteri onay paneli — API hazır.
- Hukuk: tehlikeli kategori listesi ve 18+ beyan metni için hukukçu teyidi; biyometrik aydınlatma genel KVKK paketinde.
- Komut 6D/6G (boş zaman doldurma, mesleki gelişim içerikleri) yapılmadı: "Daha sonra" önceliği.
