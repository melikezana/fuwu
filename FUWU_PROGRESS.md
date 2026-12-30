# FUWU — İlerleme Günlüğü (devam edilebilir)

Bu dosya yeni bir Claude oturumunun aynı işi tekrarlamadan devam etmesi içindir. Her fazın sonunda güncellenir.
Kaynak direktif: Master Autonomous Development & Global Market Launch Directive V3.0 (14 Aralık 2026).

## Durum özeti (son güncelleme: 2026-12-15 21:45)

| Faz | Durum | Kanıt |
|---|---|---|
| 0 Yedek + ortam | TAMAM | `yedek-2026-12-15-kalan` (main ffd52ed), `mobil-yedek-2026-12-15-kalan` (109b9ab); prod migration 20261215000100–000400 uygulandı |
| 1 Araştırma | TAMAM | docs/research/* (7 dosya), ~628 gerçek kayıt (284 müşteri / 269 usta + rakip); Ekşi/Reddit BLOCKED |
| 2 Kod denetimi | TAMAM | docs/KNOWN_ISSUES.md (P0/P1 yok) |
| 3 P0/P1 | TAMAM | bağımsız denetim P1 + 5 P2 kapatıldı |
| 4 Araştırma → özellik | TAMAM | Rescue, vaka no, Safe Visit, Fuwi cevapları (PR #48); FUWU Home (Evim), doğrulanmış yorum + usta yanıtı, varış penceresi (PR #50) — canlı |
| 5 UI/UX | KISMEN TAMAM | docs/FUWU_KALITE_DENETIMI_2026-12-14.md (14 genişlik × 3 tarayıcı CI kapısı) |
| 6 Auth/DB | KISMEN TAMAM | scripts/test-backend-migrations.mjs (RLS, definer matrisi, 78 kontrol) |
| 7 AI | KISMEN TAMAM | Fuwi bilgi tabanı + enjeksiyon koruması; AI maliyet ölçümü (`ai_usage`, panelde token/maliyet, PR #50); eval:assistant anahtarsız ölçülemiyor |
| 8 Ödeme | KISMEN | iyzico sandbox korunuyor; canlı tahsilat kapalı (şirket yok) |
| 9 Analitik | TAMAM | product_events + kurucu paneli (canlı) |
| 10 SEO/ASO/pazarlama | TAMAM (plan) | FUWU_30_DAY_GROWTH_PLAN.md; SEO altyapısı mevcut |
| 11 Test/CI | TAMAM | backend-quality, local-supabase-e2e, ui-quality zorunlu; gitleaks + Semgrep (OWASP/JS/TS/secrets, 0 bulgu) + Dependabot; action'lar SHA'ya sabit; yük testi docs/LOAD_TEST.md |
| 12 Bağımsız denetim | TAMAM | PR #48 ve PR #50 ayrı ajanla denetlendi; P1/P2'ler kapatıldı, P3'ler KNOWN_ISSUES |
| 13-14 Deploy | SÜREKLİ | Her PR CI yeşil + kurucu onayı ile main → Vercel |
| 15 Mağaza | HAZIRLIK TAMAM / BUILD BLOCKED | mobil repo docs/STORE_SUBMISSION.md |
| 16 Rapor | TAMAM | FUWU_RELEASE/SECURITY/TEST/MARKET_RESEARCH/LAUNCH_CHECKLIST/30_DAY/FOUNDER_ACTIONS |

## Canlıda olan (15 Aralık itibarıyla)
Ek (PR #95, #98 web + #96, #97 mobil, 30 Aralık — kurucu kararı "her kullanıcının kendi sekreteri"): usta panelinde Fuwi sekreter kartı ve "Fuwi'ye sor" (iş, boş saat, kazanç, iptal; kural tabanlı, model yok), onaylı izin günü (`partner_add_time_off`, prod migration 20261230100000 uygulandı; yayın incelemesine düşürmez), müşteri hesabında ve mobil Siparişlerim sekmesinde müşteri sekreteri, Fuwi cevaplarında sunucu taraflı kısalık sınırı (`src/lib/ai/concise.ts`, istem sürümü 2026.12.30-kisa-v1), keşif hizmetinde fiyat notu, sipariş sayfasında teslim kaydı. Yedekler: `yedek-2026-12-30-usta-musteri-sekreter`, `yedek-2026-12-30-fuwi-kisa-teslim-kaydi`, `mobil-yedek-2026-12-30-sekreter`, `mobil-yedek-2026-12-30-fuwi-kisa`. Durum belgesi: docs/ai/USTA_AI_CALISANI_DURUM_2026-12-30.md. Açık: saat aralığı kapatma, teklif taslağı, ekip rolleri, mobil cihaz testi (yapılmadı), kartların canlıda gerçek veriyle görsel kontrolü (yapılmadı).
Ek (PR #61 web + #62 mobil, 15 Aralık akşam — kurucu geri bildirimi): Fuwi ev dışı istekte 4 dilde kapsam cevabı (usta aramaz, model çağrılmaz); her anlık bildirim Hesabım › Bildirimler'e de yazılır ve dokununca sayfa açılır (SW v6 + uygulamada gezinti hazır olunca yönlendirme); e-postadaki 6 haneli kodla giriş (bağlantı başka tarayıcıda açılsa da); usta başvurusunda SMS kapalıyken kod beklenmez. Yedekler: `yedek-2026-12-15-hata-duzeltme`, `mobil-yedek-2026-12-15-hata-duzeltme`.
Ek (PR #50, 15 Aralık öğleden sonra): FUWU Home "Evim" (tamamlanan hizmetler, yeniden al, 3/6/12 ay bakım hatırlatması, favoriler; pg_cron `fuwu-maintenance-reminders` 09:30), doğrulanmış yorum (yalnızca tamamlanmış sipariş) + usta yanıtı, varış penceresi, AI maliyet ölçümü, Semgrep/Dependabot.
Ek (PR #48): FUWU Rescue, kurucu paneli + ürün analitiği, vaka numarası, Safe Visit, Fuwi usta/iptal cevapları, gitleaks CI.

Sabit fiyatlı doğrudan satın alma, Fuwi (yazı/ses/fotoğraf, 4 dil), usta başvurusu sohbette belgeyle, Face ID (yola çıkış + kapı), kapı kodu (iki taraflı konum), canlı takip (web+app+admin), ek iş onayı, numarasız mesaj/arama, 1 saat hatırlatma, kapıda nakit/IBAN, mesafeli sözleşme kaydı, ekip (çırak) ataması, admin sipariş dosyası.

## Kurucunun yapması gerekenler (engel listesi)
- Şirket kuruluşu → iyzico canlı başvurusu → canlı kart tahsilatı (kod hazır, kapalı).
- Netgsm: maskeli arama ve SMS OTP için panelden anahtar girişi.
- Supabase Auth › Email Templates › Magic Link: şablonda `{{ .Token }}` (6 haneli kod) olduğundan emin ol; yerel şablon `supabase/templates/magic_link.html` örnektir.
- Apple Developer / Google Play Console hesapları; EAS build (ikonlar güncel, yeni build gerekli).
- Supabase Auth → "Leaked password protection" açma.
- Google Search Console doğrulaması.
- Eski geçici dallar `gorsel-temel/kalite-denetimi`, `ikon-hizmet`, `iki-tarafli-guvence`, `direktif-v3`, `mobil-ikon-hizmet` silinebilir (API engelli).
- Açık iş: iki işçili e2e'yi üretim moduna taşıma (KNOWN_ISSUES #6).
- AI maliyeti dolar olarak görmek için `app_settings.ai_model_prices` (USD/1M token, model başına) girilmeli; girilmezse panel yalnızca token gösterir.
- Eski dal `direktif-v3-kalan` silinebilir (API engelli).

## Çalışma kuralları
CLAUDE.md geçerlidir. Onay gereken işlemler: prod DB değişikliği, veri silme, canlı ödeme, ücretli servis, main birleştirme, deploy, mağaza yayını, komisyon/ücret. Kurucu 14 Aralık 23:04'te "onay veriyorum sen çalış" dedi; geri alınamaz ve iki yöne gidebilecek kararlarda yine durulur.
