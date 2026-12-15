# FUWU — Kurucunun Yapması Gerekenler (15 Aralık 2026)

Yalnızca senin yapabileceğin işler; sıra önem sırasıdır. Hiçbiri için bana anahtar/şifre yazma — panellere kendin gir.

## Bugün
0. **Fuwi'nin yapay zekâsı kapalı (15 Aralık 18:55 tespit):** Admin › Sağlık panelinde OpenAI "kredi/kota bitmiş", Anthropic "anahtar geçersiz (401)". Fuwi şu an kural tabanlı yedek modda çalışıyor (fotoğraf analizi ve serbest metin anlayışı yok). Yapılacak: OpenAI panelinde faturalandırmaya kredi ekle **ya da** Anthropic'ten yeni anahtar alıp Vercel › Environment Variables › `ANTHROPIC_API_KEY` olarak yapıştır ve "Redeploy" yap. Admin › Sağlık › "Yapay zekâyı dene" ile doğrula. Anahtarı bana yazma.

## Bu hafta
1. **Usta arzı (en kritik):** Kozyatağı'nda saha ziyareti; usta QR kartı (`/tmp/qr/fuwu-usta-qr.png` → `?fuwi=usta`). Hedef ilk 10 başvuru. Yayına alma admin'den (belge incelemesi).
2. **Netgsm:** Admin › Ayarlar'da SMS/arama anahtarlarını gir → SMS OTP ve maskeli arama açılır.
3. **Supabase Auth → Leaked password protection:** aç (Dashboard › Authentication › Settings).
4. **Google Search Console:** fuwu.com.tr doğrula; sitemap gönder (`/sitemap.xml`). Google İşletme Profili aç.
5. **Garanti/tekrar ziyaret politikası kararı:** "7 gün içinde aynı arıza → ücretsiz tekrar ziyaret" vaadi verilecekse hukuki metinle birlikte; verilmeyecekse mevcut "Sorun Bildir" akışı kalır.

## Şirketleşince
6. iyzico canlı başvurusu → `admin/settings` vergi dairesi ve kart ödemesi açma (kod hazır, sandbox korunuyor).
7. Emanet/otomatik komisyon tahsili (şirket + ödeme sağlayıcısı onayı).

## Mağaza
8. Apple Developer Program + Google Play Console hesapları; `eas build` (mobil repo `docs/STORE_SUBMISSION.md`), iç test, ekran görüntüleri, inceleme test hesabı.
9. Sentry mobil DSN (varsa) ve web Sentry projesinin aktif olduğunu kontrol et.

## Pazarlama
10. 20 müşteri + 20 usta mülakatı (`FUWU_30_DAY_GROWTH_PLAN.md` soru seti); sonuçları `docs/research/INTERVIEWS.md`'ye tarih/sayıyla.
11. Reklam bütçesi kararı (0 / 5.000 / 15.000 ₺ senaryoları) — harcama başlamadan `ad_spend` panelde izlenemez; başlayınca söyle, kurucu paneline gireriz.

## Küçük temizlik
12. GitHub'da geçici dal `gorsel-temel/kalite-denetimi` silinebilir (API'den engelli).
