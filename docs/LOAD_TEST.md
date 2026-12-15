# FUWU — Yük Testi (15 Aralık 2026, yerel laboratuvar)

Ortam: tek konteyner, 2 vCPU, `next build` + `next start` (anahtarsız build: veritabanı yok, sayfalar "kurulum eksik" durumunu çizer), autocannon, 30 s, 2 ısınma isteği. **Bu sonuçlar Vercel'i ya da Supabase'i ölçmez**; tek Node sürecinin SSR tavanını gösterir. Production'da Vercel her isteği ayrı fonksiyon örneğinde çalıştırır (yatay ölçek), asıl darboğaz veritabanı ve dış servislerdir.

| Senaryo | Eşzamanlı | İstek/sn (ort.) | p50 | p97.5 | Hata |
|---|---|---|---|---|---|
| `/` | 100 | 126 | 349 ms | 1,17 s | 3 zaman aşımı / 4k |
| `/` | 1000 | 122 | 1,47 s | 2,6 s | 2k zaman aşımı / 7k (tek süreç doygun) |
| `/api/commerce/catalog` | 100 | 174 | 149 ms | 1,19 s | 0 |
| `/services` | 100 | 145 | 166 ms | 3,2 s | 6 zaman aşımı / 3k |

Yorum: 100 eşzamanlı kullanıcı tek süreçte bile kabul edilebilir (p50 < 0,7 s); 1.000 eşzamanlı tek süreçte doyar — Vercel'de bu, çok örnek ve CDN önbelleğiyle (herkese açık sayfalar `s-maxage`) karşılanır. 10.000 kullanıcı = toplam kullanıcı; eşzamanlı tepe pilotta < 100 beklenir.

Büyümede darboğaz adayları (sırayla): (1) `commerce_slots` takvim hesabı (usta × gün; indeksli ama hesaplamalı) → sonuç önbelleği 30 s; (2) Fuwi model çağrısı (saatlik bütçe + sağlayıcı sırası) → kural tabanlı yedek; (3) `order_presence` yazma sıklığı (yolda 10 s) → 10.000 aktif siparişte Realtime yerine yoklama aralığını uzat; (4) pg_net hatırlatma tetikleyicisi (5 dk) → toplu gönderim 50/çağrı; (5) Supabase bağlantı havuzu (PgBouncer) — Vercel fonksiyon başına bağlantı; `createSupabaseServiceRoleClient` tekil.
Yapılmadı: Supabase'e karşı yük testi (production'a kontrolsüz yük verilmez; izole Supabase CI'da yalnızca e2e). Staging ortamı açılırsa aynı komutlar `PENTEST_TARGET` benzeri hedefle tekrarlanır.
