# FUWU — İlerleme Günlüğü (devam edilebilir)

Bu dosya yeni bir Claude oturumunun aynı işi tekrarlamadan devam etmesi içindir. Her fazın sonunda güncellenir.
Kaynak direktif: Master Autonomous Development & Global Market Launch Directive V3.0 (14 Aralık 2026).

## Durum özeti (son güncelleme: 2026-12-14 23:05)

| Faz | Durum | Kanıt |
|---|---|---|
| 0 Yedek + ortam | TAMAM | `yedek-2026-12-14-iki-tarafli` (main b6e6ee4), `mobil-yedek-2026-12-14-iki-tarafli` (d00bb93); Supabase prod migration 20261214000100 uygulandı |
| 1 Araştırma | BAŞLADI | docs/research/* |
| 2 Kod denetimi | BEKLİYOR | docs/KNOWN_ISSUES.md |
| 3 P0/P1 | BEKLİYOR | |
| 4 Araştırma → özellik | BEKLİYOR | |
| 5 UI/UX | KISMEN TAMAM | docs/FUWU_KALITE_DENETIMI_2026-12-14.md (14 genişlik × 3 tarayıcı CI kapısı) |
| 6 Auth/DB | KISMEN TAMAM | scripts/test-backend-migrations.mjs (RLS, definer matrisi, 78 kontrol) |
| 7 AI | KISMEN TAMAM | Fuwi bilgi tabanı + enjeksiyon koruması; eval:assistant anahtarsız ölçülemiyor |
| 8 Ödeme | KISMEN | iyzico sandbox korunuyor; canlı tahsilat kapalı (şirket yok) |
| 9 Analitik | BEKLİYOR | |
| 10 SEO/ASO/pazarlama | BEKLİYOR | |
| 11 Test/CI | TAMAM (temel) | backend-quality, local-supabase-e2e, ui-quality zorunlu kapılar |
| 12 Bağımsız denetim | BEKLİYOR | |
| 13-14 Deploy | SÜREKLİ | Her PR CI yeşil + kurucu onayı ile main → Vercel |
| 15 Mağaza | BEKLİYOR | |
| 16 Rapor | BEKLİYOR | FUWU_RELEASE_REPORT.md vb. |

## Canlıda olan (14 Aralık itibarıyla)
Sabit fiyatlı doğrudan satın alma, Fuwi (yazı/ses/fotoğraf, 4 dil), usta başvurusu sohbette belgeyle, Face ID (yola çıkış + kapı), kapı kodu (iki taraflı konum), canlı takip (web+app+admin), ek iş onayı, numarasız mesaj/arama, 1 saat hatırlatma, kapıda nakit/IBAN, mesafeli sözleşme kaydı, ekip (çırak) ataması, admin sipariş dosyası.

## Kurucunun yapması gerekenler (engel listesi)
- Şirket kuruluşu → iyzico canlı başvurusu → canlı kart tahsilatı (kod hazır, kapalı).
- Netgsm: maskeli arama ve SMS OTP için panelden anahtar girişi.
- Apple Developer / Google Play Console hesapları; EAS build (ikonlar güncel, yeni build gerekli).
- Supabase Auth → "Leaked password protection" açma.
- Google Search Console doğrulaması.
- Eski geçici dal `gorsel-temel/kalite-denetimi` silinebilir (API engelli).

## Çalışma kuralları
CLAUDE.md geçerlidir. Onay gereken işlemler: prod DB değişikliği, veri silme, canlı ödeme, ücretli servis, main birleştirme, deploy, mağaza yayını, komisyon/ücret. Kurucu 14 Aralık 23:04'te "onay veriyorum sen çalış" dedi; geri alınamaz ve iki yöne gidebilecek kararlarda yine durulur.
