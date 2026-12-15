# FUWU — Fırsat Matrisi (araştırma → ürün)

Tarih: 14–15 Aralık 2026 (15 Aralık ek örneklemiyle güncel). Kaynaklar: `CUSTOMER_PAIN_POINTS.md` (~284 müşteri kaydı), `PROVIDER_PAIN_POINTS.md` (~269 usta kaydı; Google Play "Armut Hizmet Veren" 60 yorum dahil), `COMPETITOR_MATRIX.md`, `MARKET_GAPS.md`. Örneklem sektörü temsil etmez; sıralama bir hipotez listesidir ve 20 müşteri + 20 usta mülakatıyla doğrulanmalıdır (`FUWU_MARKET_RESEARCH.md`).

Durum sözlüğü: **CANLI** = fuwu.com.tr'de çalışıyor · **BU OTURUM** = 15 Aralık PR'ında · **PLANLI** = tasarlandı, yapılmadı · **KURUCU** = finansal/hukuki karar gerekir.

## En önemli 20 problem (kanıta dayalı)

Ek örneklem (15 Aralık) sonrası: müşteri tarafında kalitesiz işçilik/hasar 2. sıraya çıktı (+17), kişisel veri 6. sıraya (+16; izinsiz hesap/ilan alt teması); usta tarafında ilk 5 değişmedi, yeni ID'ler: uzak bölge fırsatları, uygulama teknik gecikmesi, silinen profilin Google'da kalması, iş sonrası ödenmeme, iş kazası/sigorta. Yeni müşteri P19: ön ödemeli modelde iptal/abonelik şeffaflığı → FUWU'da ön ödeme yok (yapısal).

| # | Problem | Taraf | Kanıt (örneklem) | Şiddet | FUWU çözümü | Durum |
|---|---|---|---|---|---|---|
| 1 | Usta gelmedi / son dakika iptal | Müşteri | ~42 | 4 | Yola çıkış Face ID + canlı takip; 1 saat önce iki tarafa hatırlatma; **FUWU Rescue**: usta iptalinde anında bildirim + "Başka Usta Bul"; admin usta iptal raporu | CANLI + BU OTURUM |
| 2 | Kazanılmayan iş için teklif ücreti | Usta | ~37 | 5 | Teklif yok, lead ücreti yok; yalnızca tamamlanan işten komisyon (pilotta %0) | CANLI (yapısal) |
| 3 | Sahte / yanıltıcı talep, geçersiz numara | Usta | ~28 | 5 | Sipariş = doğrulanmış müşteri (e-posta/telefon) + gerçek takvim saati; talep değil satın alma | CANLI |
| 4 | Kalitesiz işçilik / tekrar arıza / hasar | Müşteri | ~25 + 9 | 4 | İki taraflı tamamlama onayı; "Sorun Bildir" tamamlandıktan sonra da açık; vaka numarası; sık vakada yayın askısı | CANLI + BU OTURUM (vaka no) |
| 5 | Destek ulaşılamıyor / "görüştük" deyip çözmüyor | Müşteri+Usta | ~29 + 8 | 3 | Vaka numarası ve 24 saat dönüş sözü; admin vaka kuyruğu; Fuwi destek yönlendirmesi | BU OTURUM |
| 6 | Hesap askıya alma, gerekçesiz "iş fırsatı yok" | Usta | ~24 | 5 | Yayın incelemesi gerekçeli; ustanın "itiraz" vakası; admin eylem makbuzu | CANLI |
| 7 | Haksız puan / yorum | Usta | ~22 | 4 | Yorum yalnızca tamamlanmış siparişten; usta müşteriyi puanlar (çift taraflı) | CANLI; usta yanıtı PLANLI |
| 8 | Sürpriz ek ücret | Müşteri | ~20 | 4 | Ek iş yalnızca müşteri onayıyla; eski/yeni tutar kayıtta; kapıda sabit tutar | CANLI |
| 9 | Ön ödeme / kapora sonrası kaybolma | Müşteri | ~18 | 5 | İş bitmeden ödeme yok (kapıda nakit/IBAN); platform dışı ödeme uyarısı | CANLI; emanet KURUCU (şirket) |
| 10 | İş yarım bırakıldı / teslim edilmedi | Müşteri | ~19 | 5 | Usta "bitti" der, müşteri iş yerinde onaylar; onaysız kapanmaz | CANLI |
| 11 | Yüksek / şeffaf olmayan ücret | Usta | ~12 | 4 | Yayımlanmış tek oran; panelde her işte komisyon görünür | CANLI |
| 12 | Kişisel veri: numara paylaşımı, ısrarlı arama, hesap silinememesi | Müşteri | ~28 | 3–4 | Numarasız mesaj + maskeli arama (Netgsm); hesap silme sayfası; konum geçmişi tutulmaz | CANLI (arama Netgsm anahtarı KURUCU) |
| 13 | Güvenlik: eve giren yabancı, sahte usta | Müşteri | ~7 | 5 | Belgeyle doğrulama, Face ID (yola çıkış + kapı), kapı kodu, profil fotoğrafı eşleşmesi; **Safe Visit**: randevuyu yakınla paylaş (adres/kod olmadan) | CANLI + BU OTURUM |
| 14 | Yorumlara güvensizlik | Müşteri | ~8 | 3 | "Doğrulanmış sipariş" yorumu, sahte profil yok (örnek profiller açıkça etiketli) | CANLI; itiraz etiketi PLANLI |
| 15 | İade yavaş / yok | Müşteri | ~21 | 4 | Kapıda ödeme = iade sorunu yok; kart açılınca iade matrisi | CANLI; kart KURUCU |
| 16 | Cüzdan / bakiye iade tuzağı | Usta | ~5 | 3 | Cüzdan yok, ön yükleme yok | CANLI (yapısal) |
| 17 | Randevu saati tek taraflı değişiyor / geç geliniyor | Müşteri | ~8 | 3 | Saat takvimden kesin; değişiklik = iptal + yeniden seçim; canlı ETA | CANLI; varış penceresi PLANLI |
| 18 | Uzun onboarding / ön maliyet | Usta | ~4 | 3 | Fuwi'de 5 adım + belge fotoğrafı; ücretsiz | CANLI |
| 19 | Garanti vaadi işe yaramıyor | Müşteri | ~10 | 4 | Garanti vaadi verilmiyor; 7 gün içinde sorun bildirimi + vaka | KURUCU (garanti politikası) |
| 20 | Fiyat belirsizliği (teklifler çok farklı) | Müşteri | ~7 | 3 | Sabit paket fiyat + kapsam/hariçler baştan yazılı | CANLI |

## İlk 10 için somut ürün geliştirmeleri

1. **No-show (P1)** — yola çıkış Face ID (`order_depart_verifications`), hatırlatma (`commerce_claim_due_reminders` + pg_cron), Rescue (`cancelled_by`, `rescuePush`, "Başka Usta Bul"), admin `admin_provider_cancellations`. Ölçüm: `booking_cancelled{source=provider}` olayı.
2. **Teklif ücreti (U-P1)** — yapısal; pazarlama mesajı: "Teklif verme, iş al." (`FUWU_30_DAY_GROWTH_PLAN.md`).
3. **Sahte talep (U-P2)** — doğrulanmış müşteri kapısı `commerce_place_order` (e-posta/telefon doğrulaması); Fuwi usta sorularında anlatılıyor.
4. **İşçilik / hasar (P4)** — tamamlanan siparişte "Sorun Bildir" süresiz açık (iki taraflı onay); vaka numarası (bu oturum). 7 gün tekrar ziyaret vaadi KURUCU kararı.
5. **Destek (P5)** — vaka numarası + 24 saat sözü (bu oturum); admin `/admin/verifications` kuyruğu; `support_requested` olayı kurucu panelinde.
6. **Askı gerekçesi (U-P5)** — yayın incelemesi kayıtları; ustanın "appeal" vakası; admin makbuzu (`admin_provider_action_receipts`).
7. **Haksız puan (U-P4)** — yorum = tamamlanmış sipariş; usta puanı (`customer_ratings`). PLANLI: usta yanıtı (S).
8. **Ek ücret (P6)** — `commerce_propose_extra` + `trust_scope_change`; "Diğer" kalem manuel tutar; `price_change_requested/approved` olayları.
9. **Ön ödeme (P2)** — kapıda ödeme; Fuwi "ödeme" cevabı; emanet şirketleşince (KURUCU).
10. **Güvenlik (P11)** — Face ID + kapı kodu + canlı takip + **Safe Visit paylaşımı** (bu oturum) + "Sorun Bildir › güvenlik".

## Rakip boşluklarından fırsat (MARKET_GAPS.md özeti)

- Türkiye'de sabit fiyatla doğrudan satın alma yok → FUWU'nun ana farkı (Armut kopyalarsa teklif-ücreti gelirini keser).
- Yapay zekâ ile ihtiyaç analizi Türkiye'de yok (Thumbtack/Angi 2026'da başladı) → Fuwi; ölçüm `ai_diagnosis_*`.
- Numarasız iletişim ve konumla açılan kapı kodu hiçbir TR rakipte yok.
- Geride: arz, SEO, marka, emanet/garanti → dar-derin Kozyatağı pilotu; büyüme planı buna göre.
