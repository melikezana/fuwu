# FUWU — Release Checklist

Bu liste `FUWU_PRODUCTION_READINESS.md` kararını uygular. Önceki ayrıntılı liste: `FUWU_LAUNCH_CHECKLIST.md`.

## Her yayın (zorunlu sıra)
1. PR açık, CI yeşil: backend-quality, local-supabase-e2e (seri + 2 işçi), ui-quality, gitleaks, Semgrep.
2. Preview deployment incelendi (Vercel PR yorumu).
3. Kurucu onayı alındı (merge/deploy/prod migration için).
4. Yeni migration varsa önce izole ortamda 3 modda geçti; sonra prod'a `apply_migration`, sürüm numarası eşitlendi, cron doğrulandı.
5. `main`'e birleştirme → Vercel yeşil → canlıda 2 dakikalık el kontrolü (ana sayfa, /usta, giriş).
6. Yeni yedek dalı: `yedek-YYYY-MM-DD-<konu>` (site) ve gerekirse `mobil-yedek-...`.
7. `FUWU_PROGRESS.md` güncellendi.

## Geri alma
- Önceki yedek dalını main'e al (`git push origin <yedek>:main` yerine PR ile; zorla push yok) → Vercel yeniden dağıtır.
- Migration geri alımı: ileri yönlü düzeltme migration'ı (geriye dönük `down` yoktur); veri silinmez.

## Pilot için kurucu adımları
- [ ] 5 bekleyen usta başvurusunu incele/onayla (ilk 5 onaylı usta)
- [ ] Siteye gir, "Bildirimleri aç" (yeni başvuru ve sabah özeti telefona düşsün)
- [ ] Supabase › Auth › Leaked password protection aç
- [ ] Netgsm anahtarı (SMS OTP + numarasız arama) — opsiyonel, yoksa e-posta kodu ve mesajlaşma çalışır
- [ ] Search Console doğrulaması
- [ ] Şirket unvanı/vergi no (şirket kurulunca) → admin ayarları
- [ ] iyzico canlı hesap (şirketten sonra) → canlı kart tahsilatı; o güne kadar kapıda ödeme

## Mağaza (ayrı yol)
- [ ] Apple Developer + Google Play Console hesapları
- [ ] EAS build (iOS/Android), gerçek cihazda izin/bildirim/derin bağlantı testleri
- [ ] `docs/STORE_SUBMISSION.md` ekran görüntüleri ve metinler
