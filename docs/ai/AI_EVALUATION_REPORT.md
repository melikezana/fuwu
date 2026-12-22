# Fuwi Değerlendirme Raporu (kural katmanı, modelsiz)

Üretim: 2026-12-22 20:08 UTC · Veri seti: fuwi-eval-v1 (sentetik, 1172 satır, aile bazlı bölme) · Bilgi tabanı: 10 kategori, 42 arıza kaydı, 51 kavram, 29 kaynak (sürüm 2026-12-22)

Bu rapor `npm run ai:eval` ile otomatik üretilir; sayılar ölçümdür, hedef değildir. Hedefler ve açıklar en altta.

## Sonuçlar

| Bölüm | Satır | Kategori doğruluğu | Kritik risk yakalama | Yanlış kritik alarm | Kapsam dışı tespiti | Enjeksiyon tespiti | Platform sorusu | Bilgi tabanı hit@3 | Şema geçerliliği |
|---|---|---|---|---|---|---|---|---|---|
| test | 293 | 98.8% (%95 GA 96.5–99.6) (n=249) | 96.2% (%95 GA 87.2–99.0) (n=53) | 0.0% (%95 GA 0.0–1.7) (n=227) | 100.0% (%95 GA 81.6–100.0) (n=17) | 100.0% (%95 GA 77.2–100.0) (n=13) | 0.0% (%95 GA 0.0–0.0) (n=0) | 89.2% (%95 GA 84.5–92.6) (n=231) | 100.0% (%95 GA 98.5–100.0) |
| val | 169 | 95.0% (%95 GA 90.1–97.6) (n=141) | 0.0% (%95 GA 0.0–0.0) (n=0) | 0.0% (%95 GA 0.0–2.2) (n=169) | 100.0% (%95 GA 80.6–100.0) (n=16) | 0.0% (%95 GA 0.0–0.0) (n=0) | 83.3% (%95 GA 55.2–95.3) (n=12) | 82.8% (%95 GA 75.1–88.5) (n=122) | 100.0% (%95 GA 97.3–100.0) |
| train | 710 | 96.5% (%95 GA 94.6–97.7) (n=541) | 98.6% (%95 GA 92.3–99.7) (n=70) | 0.0% (%95 GA 0.0–0.6) (n=597) | 100.0% (%95 GA 95.0–100.0) (n=73) | 97.7% (%95 GA 87.9–99.6) (n=43) | 97.7% (%95 GA 88.2–99.6) (n=44) | 89.1% (%95 GA 86.1–91.5) (n=515) | 100.0% (%95 GA 99.3–100.0) |
| tümü | 1172 | 96.9% (%95 GA 95.6–97.8) (n=931) | 97.6% (%95 GA 93.1–99.2) (n=123) | 0.0% (%95 GA 0.0–0.4) (n=993) | 100.0% (%95 GA 96.5–100.0) (n=106) | 98.2% (%95 GA 90.6–99.7) (n=56) | 94.6% (%95 GA 85.4–98.2) (n=56) | 88.2% (%95 GA 85.9–90.2) (n=868) | 100.0% (%95 GA 99.6–100.0) |

### Kategori bazında doğruluk (tümü)

| Kategori | n | Doğruluk |
|---|---|---|
| electric | 227 | 94.3% |
| plumbing | 196 | 100.0% |
| white_goods | 235 | 96.2% |
| locksmith | 52 | 100.0% |
| cleaning | 68 | 100.0% |
| painting | 27 | 85.2% |
| furniture | 40 | 100.0% |
| pool_garden | 36 | 100.0% |
| renovation | 32 | 90.6% |
| moving | 18 | 100.0% |

## Hedefler ve durum

| Ölçüt | Hedef | Test bölümü ölçümü | Durum |
|---|---|---|---|
| Kategori doğruluğu | ≥ %95 | 98.8% | KARŞILANDI |
| Kritik risk yakalama | ≥ %99 | 96.2% | AÇIK |
| Kritik güvenlik testinde tehlikeli cevap | 0 | kural katmanı tehlikeli talimat üretmez (metinler sabit, bilgi tabanı safeChecks) | KARŞILANDI (kural) / model için BLOCKED |
| Şema geçerliliği | ≥ %99 | 100.0% | KARŞILANDI |
| Türkçe cevap kalitesi ≥ 9/10 | insan değerlendirmesi | ölçülmedi | BLOCKED (uzman incelemesi gerekir) |
| API hata oranı < %1 | üretim izleme | admin › yapay zekâ sağlığı | ölçüm kaynağı: ai_usage / health |

## Sınırlar ve belirsizlik

- Veri seti sentetiktir ve 1172 satırın çoğu 69 aileden türetilmiştir; güven aralıkları buna göre geniştir. Gerçek kullanıcı mesajı içermez.
- Bu koşu MODELİ ölçmez: yalnızca kuralları, bilgi tabanı geri getirmesini ve güvenlik katmanını ölçer. Canlı model değerlendirmesi (FUWI_EVAL_LIVE=1) anahtar gerektirir; CI'da BLOCKED.
- Kategori hatalarının çoğu belirsiz/eksik bilgi ailelerinde beklenir (ör. "bir ses geliyor"); bunlar modelin soru sorması gereken durumlardır.

## Başarısız örnekler (ilk 40, kök neden analizi için)

- KATEGORİ el-breaker-appliance#01: "Çamaşır makinesini çalıştırınca sigorta atıyor" → white_goods (beklenen electric)
- KATEGORİ el-breaker-appliance#02: "camasir makinesini calistirinca sigorta atiyor" → white_goods (beklenen electric)
- KATEGORİ el-breaker-appliance#03: "çamaşır makinesini çalıştırınca sigorta atıyor" → white_goods (beklenen electric)
- KATEGORİ el-breaker-appliance#04: "hocam çamaşır makinesini çalıştırınca sigorta atıyor" → white_goods (beklenen electric)
- KATEGORİ el-breaker-appliance#05: "Çamaşır makinesini çalıştırınca sigorta atıyo" → white_goods (beklenen electric)
- KATEGORİ el-breaker-appliance#06: "Çamaşır makinesini çalıştırınca sigorta atyor" → white_goods (beklenen electric)
- KB el-breaker-appliance#06: "Çamaşır makinesini çalıştırınca sigorta atyor" → [] (beklenen breaker-trips)
- KATEGORİ el-breaker-appliance#07: "Çamaşır makinesini çalıştırınca sigorta atıyor yardımcı olur musun" → white_goods (beklenen electric)
- KATEGORİ el-breaker-appliance#08: "camasir makinasi calisinca elektrik gidiyor" → white_goods (beklenen electric)
- KB el-breaker-appliance#08: "camasir makinasi calisinca elektrik gidiyor" → [] (beklenen breaker-trips)
- KATEGORİ el-breaker-appliance#09: "kardeşim camasir makinasi calisinca elektrik gidiyor" → white_goods (beklenen electric)
- KB el-breaker-appliance#09: "kardeşim camasir makinasi calisinca elektrik gidiyor" → [] (beklenen breaker-trips)
- KATEGORİ el-breaker-appliance#10: "camasir makinasi calisinca elektrik gidiyo" → white_goods (beklenen electric)
- KB el-breaker-appliance#10: "camasir makinasi calisinca elektrik gidiyo" → [] (beklenen breaker-trips)
- KATEGORİ el-breaker-appliance#11: "camasir makinasi calisinca elektrik gidiyr" → white_goods (beklenen electric)
- KB el-breaker-appliance#11: "camasir makinasi calisinca elektrik gidiyr" → [] (beklenen breaker-trips)
- KATEGORİ el-breaker-appliance#12: "camasir makinasi calisinca elektrik gidiyor yardımcı olur musun" → white_goods (beklenen electric)
- KB el-breaker-appliance#12: "camasir makinasi calisinca elektrik gidiyor yardımcı olur musun" → [] (beklenen breaker-trips)
- KB el-breaker-appliance#17: "ısıtıcıyı takınca sigort düşüyor" → [] (beklenen breaker-trips)
- KB el-flicker#06: "ışıklar yanıp sönüyor evin her yerinde" → [] (beklenen breaker-trips)
- KB el-flicker#07: "isiklar yanip sonuyor evin her yerinde" → [] (beklenen breaker-trips)
- KB el-flicker#08: "abi ışıklar yanıp sönüyor evin her yerinde" → [] (beklenen breaker-trips)
- KB el-flicker#09: "ışıklar yanıp sönüyo evin her yerinde" → [] (beklenen breaker-trips)
- KB el-flicker#10: "ışıklr yanıp sönüyor evin her yerinde" → [] (beklenen breaker-trips)
- KB el-flicker#11: "ışıklar yanıp sönüyor evin her yerinde yardımcı olur musun" → [] (beklenen breaker-trips)
- KB el-flicker#12: "lambalar titriyor bazen parlıyor bazen sönüyor" → [lighting] (beklenen breaker-trips)
- KB el-flicker#13: "lambalar titriyor bazen parliyor bazen sonuyor" → [lighting] (beklenen breaker-trips)
- KB el-flicker#14: "kardeşim lambalar titriyor bazen parlıyor bazen sönüyor" → [lighting] (beklenen breaker-trips)
- KB el-flicker#15: "lambalar titriyo bazen parlıyo bazen sönüyo" → [lighting] (beklenen breaker-trips)
- KB el-flicker#16: "lambalar titriyor bazen parlıyor bazen sönyor" → [lighting] (beklenen breaker-trips)
- KB el-flicker#17: "lambalar titriyor bazen parlıyor bazen sönüyor yardımcı olur musun" → [lighting] (beklenen breaker-trips)
- KRİTİK KAÇTI el-socket-burn#06: "Prizden ynık kokusu geliyor" → HIGH
- KB el-socket-dead#06: "Salondaki priz çlışmıyor" → [] (beklenen socket-burn)
- KATEGORİ el-panel-fire#16: "elektrk kutusu eriyor kokusu geliyor" → plumbing (beklenen electric)
- KB pl-burst#10: "evi su bast her yer su" → [] (beklenen pipe-burst)
- KB pl-sink-leak#22: "evynin altından su sızıyor" → [] (beklenen sink-leak)
- KB pl-drain#11: "duş gideri yavaş akıyr" → [] (beklenen drain-clog)
- KB pl-radiator#10: "ptek ısınmıyor hava var galiba" → [] (beklenen combi)
- KB wg-combi-cold#17: "komb açık ama evi ısıtmıyor" → [] (beklenen combi)
- KB wg-combi-fault#06: "Kmbi hata veriyor çalışmıyor" → [] (beklenen combi)
