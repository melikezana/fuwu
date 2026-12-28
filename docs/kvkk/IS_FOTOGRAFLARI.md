# İş fotoğrafları — KVKK uyum notu (29 Aralık 2026)

Kurucu isteği: usta işe başlarken 2, bitirirken 2 fotoğraf çeker; tek cümle not yazar ("Batarya değişti, sızıntı testi yapıldı"); müşteri bitişte fotoğrafları görüp hizmeti onaylar, iş kapanır. Ev içi fotoğraf kişisel veri içerebileceği için müşteri önceden bilgilendirilir ve izin verir.

## Hukuki dayanak ve ilke eşlemesi (6698 sayılı Kanun)

| İlke / madde | FUWU'da karşılığı | Kanıt |
|---|---|---|
| Aydınlatma (m.10) | Sipariş sayfasında "Fotoğraflar nasıl korunur?" açılır metni; `/kvkk` sayfasında "İş fotoğrafları" bölümü | `OrderWorkPhotos.tsx`, `src/app/kvkk/page.tsx` |
| Açık rıza (m.5/1) | Müşteri "Okudum, fotoğraf çekilmesine izin veriyorum" der; izin yoksa usta yükleyemez (`consent_required`, 409) | `work-photos.ts` `hasConsent`, API `photo` eylemi |
| Rızanın geri alınması (m.7) | "İzni geri al" → o anda tüm fotoğraflar depodan ve tablodan silinir | `revokeConsent` |
| Amaçla sınırlılık (m.4) | Yalnızca işin öncesi/sonrası belgeleme; reklam, profil ya da model eğitimi yok; Fuwi'ye gönderilmez | Bu belge, `/kvkk` metni |
| Veri minimizasyonu (m.4) | Faz başına en fazla 2 fotoğraf; sunucuda yeniden kodlama: EXIF/GPS/cihaz bilgisi silinir, uzun kenar 1600 px, JPEG | `sanitizeWorkPhoto` + `tests/unit/work-photos.test.ts` |
| Saklama süresi (m.4, m.7) | `expires_at` = yükleme + 30 gün; günlük cron depodan ve tablodan siler | `purgeExpiredWorkPhotos`, `/api/cron/commerce-expiry` |
| Veri güvenliği (m.12) | Özel kova (public=false, 3 MB, yalnızca jpeg/png/webp); tablolar istemciye kapalı (restrictive RLS); erişim yalnızca sunucu API'sinden, taraf kimliği doğrulanır; 10 dakikalık imzalı bağlantı; sihirli bayt kontrolü; oran sınırı 20/dk | Migration `20261229100000_order_work_photos.sql`, `trust-db-checks.mjs`, `tests/security/order-work-photos-api.test.ts` |
| Hesap verebilirlik | `audit_logs`: izin verildi/geri alındı, fotoğraf eklendi/kaldırıldı — yalnızca olay ve sayılar, fotoğraf yolu ya da not yazılmaz | `work-photos.ts` `audit()` |
| Kimler görür | Müşteri, siparişin ustası, işe atanmış ekip üyesi (crew_order_view ile); FUWU destek yalnızca uyuşmazlıkta (service role) | API `resolveParty` |

## Akış
1. Sipariş onaylandıktan sonra müşteri sipariş sayfasında aydınlatma metnini okur ve izin verir. Ustaya "Fotoğraf izni verildi" bildirimi gider.
2. Usta işe başlarken (IN_PROGRESS) en fazla 2 başlangıç fotoğrafı çeker. Usta "bitti" dedikten sonra başlangıç fotoğrafı eklenemez (`phase_closed`).
3. Usta bitirince en fazla 2 bitiş fotoğrafı çeker ve tek cümle not kaydeder (3–140 karakter).
4. Usta "İşi bitirdim" der → müşteriye "fotoğrafları ve notu kontrol et, onayla" bildirimi gider.
5. Müşteri fotoğrafları ve notu görür, "Hizmeti Onayla" ile işi kapatır (mevcut çift taraflı onay akışı değişmedi; fotoğraf yoksa akış eskisi gibi).
6. 30 gün sonra fotoğraflar silinir.

## Bilerek yapılmayanlar
- Fotoğraf olmadan iş kapatılamaz **kuralı konmadı**: müşteri izin vermeyebilir; hizmet bundan etkilenmemeli. Fotoğraf kanıt aracıdır, zorunluluk değil.
- Fotoğraflar Fuwi/yapay zekâya gönderilmez; herhangi bir analiz yapılmaz.
- Yüz tanıma, konum çıkarımı, otomatik karar yok.

## Açık işler
- Mobil uygulama (Expo) karşılığı: aynı API; ekran yapılacak.
- Aydınlatma metninin hukukçu kontrolü (genel KVKK paketiyle birlikte).
