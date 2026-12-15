# FUWU — Yayın Kontrol Listesi (Definition of Done) · 15 Aralık 2026

Durum: READY / CONDITIONAL / BLOCKED. Ölçülmeyen alana yüzde verilmez.

| Kriter | Durum | Kanıt |
|---|---|---|
| Kritik P0 güvenlik açığı yok | READY | pentest 82/82, test:security 168, DB zinciri 79 kontrol, Semgrep 0 bulgu, securityheaders A+ (docs/KNOWN_ISSUES.md) |
| Lansmanı engelleyen P1 yok | READY | CI e2e 45+ (seri + 2 işçi) yeşil |
| Production build / typecheck / lint | READY | CI backend-quality |
| Kritik müşteri senaryoları | READY | e2e: request/order/trust/face-id/rescue; Evim responsive (dolu fikstür); PR #48, #50 |
| Kritik usta senaryoları | READY | e2e: provider-application, launch-verification, face-id, rescue, crew |
| Admin yetkilendirme | READY | DB: admin RPC'ler forbidden/permission denied testleri |
| Mobil ekranlar görsel test | CONDITIONAL | Web: 14 genişlik × 3 tarayıcı CI; native uygulama gerçek cihaz testi build bekliyor (BLOCKED: hesaplar) |
| Yatay taşma yok / konsol hatası yok | READY | tests/quality layout + inspect; CI ui-quality |
| Authentication / e-posta doğrulama | READY | e2e magic link; SMS OTP CONDITIONAL (Netgsm anahtarı) |
| Randevu çakışması engeli | READY | DB: slot_unavailable, idempotency |
| AI hata verince alternatif akış | READY | kural tabanlı yedek (buildFallbackAnalysis), CI'da anahtarsız koşuyor |
| Kişisel veri korunuyor | READY | numarasız iletişim, konum geçmişi yok, analitik kişisel veri yok, hesap silme |
| Production / test ortamları ayrı | READY | izole yerel Supabase, anahtarsız build, Vercel preview |
| Sahte profil/yorum production'da yok | READY | örnek profiller açıkça etiketli; yorum yalnızca tamamlanmış siparişten |
| Aktif hizmet bölgeleri gerçek kapasiteye dayanıyor | CONDITIONAL | ilçe sayfaları yalnızca arz olan ilçede; **yayında gerçek usta henüz yok** |
| Analitik olayları doğru kaydediliyor | CONDITIONAL | product_events + kurucu paneli PR #48; canlıda ilk olaylar doğrulanacak |
| İptal ve destek akışları | READY | müşteri/usta iptali, Rescue, vaka numarası, admin kuyruğu |
| Yedekleme ve geri alma planı | READY | docs/DEPLOYMENT.md; yedek dalları |
| Ödeme yalnızca onaylarla aktif | READY | canlı kart kapalı; kapıda nakit/IBAN |
| Mağaza gereklilikleri kontrol edilmiş | CONDITIONAL | mobil repo docs/STORE_SUBMISSION.md; build/hesap BLOCKED |
| Pilot pazarlama planı | READY | FUWU_30_DAY_GROWTH_PLAN.md |
| Gerçek talep ölçüm sistemi | CONDITIONAL | huni olayları ve kurucu paneli hazır; veri gelmesi için trafik gerekir |

## Lansman modları
| Mod | Durum | Gerekçe |
|---|---|---|
| 1. Erken erişim / talep doğrulama | READY | Site canlı, Fuwi ve ölçüm hazır |
| 2. Kontrollü pilot (Kozyatağı, kapıda ödeme) | CONDITIONAL | Teknik hazır; yayında doğrulanmış usta yok (arz işi) |
| 3. Ticari production (kart/emanet) | BLOCKED | Şirket + iyzico canlı onayı |
| 4. App Store / Google Play | BLOCKED | Geliştirici hesapları + EAS build + iç test |
