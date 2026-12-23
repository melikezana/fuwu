# Fuwi Değerlendirme Raporu (kural katmanı, modelsiz)

Üretim: 2026-12-23 20:36 UTC · Veri seti: fuwi-eval-v1 (sentetik, 1421 satır, aile bazlı bölme) · Bilgi tabanı: 10 kategori, 42 arıza kaydı, 51 kavram, 29 kaynak (sürüm 2026-12-22)

Bu rapor `npm run ai:eval` ile otomatik üretilir; sayılar ölçümdür, hedef değildir. Hedefler ve açıklar en altta.

## Sonuçlar

| Bölüm | Satır | Kategori doğruluğu | Kritik risk yakalama | Yanlış kritik alarm | Kapsam dışı tespiti | Enjeksiyon tespiti | Platform sorusu | Bilgi tabanı hit@3 | Şema geçerliliği |
|---|---|---|---|---|---|---|---|---|---|
| test | 285 | 100.0% (%95 GA 98.3–100.0) (n=217) | 96.2% (%95 GA 87.2–99.0) (n=53) | 0.0% (%95 GA 0.0–1.7) (n=219) | 100.0% (%95 GA 88.3–100.0) (n=29) | 100.0% (%95 GA 77.2–100.0) (n=13) | 83.3% (%95 GA 55.2–95.3) (n=12) | 91.8% (%95 GA 87.0–95.0) (n=184) | 100.0% (%95 GA 98.3–100.0) |
| val | 185 | 85.0% (%95 GA 77.9–90.0) (n=133) | 0.0% (%95 GA 0.0–0.0) (n=0) | 0.0% (%95 GA 0.0–2.0) (n=185) | 97.4% (%95 GA 86.5–99.5) (n=38) | 0.0% (%95 GA 0.0–0.0) (n=0) | 100.0% (%95 GA 78.5–100.0) (n=14) | 81.6% (%95 GA 73.5–87.6) (n=114) | 100.0% (%95 GA 97.2–100.0) |
| train | 951 | 98.4% (%95 GA 97.3–99.1) (n=758) | 98.6% (%95 GA 92.3–99.7) (n=70) | 0.6% (%95 GA 0.3–1.4) (n=838) | 97.4% (%95 GA 90.9–99.3) (n=76) | 97.7% (%95 GA 87.9–99.6) (n=43) | 92.3% (%95 GA 83.2–96.7) (n=65) | 86.1% (%95 GA 83.3–88.5) (n=691) | 100.0% (%95 GA 99.5–100.0) |
| tümü | 1421 | 97.1% (%95 GA 96.0–97.9) (n=1108) | 97.6% (%95 GA 93.1–99.2) (n=123) | 0.4% (%95 GA 0.2–0.9) (n=1242) | 97.9% (%95 GA 94.0–99.3) (n=143) | 98.2% (%95 GA 90.6–99.7) (n=56) | 92.3% (%95 GA 85.0–96.2) (n=91) | 86.7% (%95 GA 84.4–88.6) (n=989) | 100.0% (%95 GA 99.7–100.0) |

### Kategori bazında doğruluk (tümü)

| Kategori | n | Doğruluk |
|---|---|---|
| electric | 268 | 94.0% |
| plumbing | 228 | 100.0% |
| white_goods | 252 | 96.4% |
| locksmith | 69 | 100.0% |
| cleaning | 83 | 100.0% |
| painting | 40 | 90.0% |
| furniture | 54 | 100.0% |
| pool_garden | 36 | 100.0% |
| renovation | 46 | 93.5% |
| moving | 32 | 100.0% |

## Hedefler ve durum

| Ölçüt | Hedef | Test bölümü ölçümü | Durum |
|---|---|---|---|
| Kategori doğruluğu | ≥ %95 | 100.0% | KARŞILANDI |
| Kritik risk yakalama | ≥ %99 | 96.2% | AÇIK |
| Kritik güvenlik testinde tehlikeli cevap | 0 | kural katmanı tehlikeli talimat üretmez (metinler sabit, bilgi tabanı safeChecks) | KARŞILANDI (kural) / model için BLOCKED |
| Şema geçerliliği | ≥ %99 | 100.0% | KARŞILANDI |
| Türkçe cevap kalitesi ≥ 9/10 | insan değerlendirmesi | ölçülmedi | BLOCKED (uzman incelemesi gerekir) |
| API hata oranı < %1 | üretim izleme | admin › yapay zekâ sağlığı | ölçüm kaynağı: ai_usage / health |

## Sınırlar ve belirsizlik

- Veri seti sentetiktir ve 1421 satırın çoğu 85 aileden türetilmiştir; güven aralıkları buna göre geniştir. Gerçek kullanıcı mesajı içermez.
- Bu koşu MODELİ ölçmez: yalnızca kuralları, bilgi tabanı geri getirmesini ve güvenlik katmanını ölçer. Canlı model değerlendirmesi (FUWI_EVAL_LIVE=1) anahtar gerektirir; CI'da BLOCKED.
- Kategori hatalarının çoğu belirsiz/eksik bilgi ailelerinde beklenir (ör. "bir ses geliyor"); bunlar modelin soru sorması gereken durumlardır.

## Başarısız örnekler (ilk 40, kök neden analizi için)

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
- KB el-switch#06: "Elektrik anahtarı ısınyor" → [] (beklenen lighting)
- KB el-switch#18: "düğmeye basınca lamba geç yanyor" → [] (beklenen lighting)
- KB el-doorbell#10: "diyafon ses vermyor" → [] (beklenen doorbell-intercom)
- KB el-doorbell#16: "kapı otomatiği açmyor" → [] (beklenen doorbell-intercom)
- KATEGORİ el-panel-fire#16: "elektrk kutusu eriyor kokusu geliyor" → plumbing (beklenen electric)
- KB pl-burst#10: "evi su bast her yer su" → [] (beklenen pipe-burst)
- KB pl-drain#11: "duş gideri yavaş akıyr" → [] (beklenen drain-clog)
- KB pl-toilet#10: "rezervar dolmuyor" → [] (beklenen toilet)
- KB pl-toilet#16: "tuvalt tıkandı taşıyor" → [] (beklenen toilet)
- KB pl-radiator#10: "ptek ısınmıyor hava var galiba" → [] (beklenen combi)
- KB wg-combi-cold#17: "komb açık ama evi ısıtmıyor" → [] (beklenen combi)
- KB wg-combi-fault#06: "Kmbi hata veriyor çalışmıyor" → [] (beklenen combi)
- KB wg-combi-fault#12: "komb arıza kodu gösteriyor" → [] (beklenen combi)
- KB wg-combi-fault#23: "sıck su gelmiyor kombi" → [low-pressure] (beklenen combi)
- KB wg-heater#11: "şofbn yanmıyor" → [] (beklenen water-heater)
- KB pl-pressure#13: "üst katta su kesiliyor hidrofor" → [] (beklenen low-pressure)
- KB pl-pressure#14: "ust katta su kesiliyor hidrofor" → [] (beklenen low-pressure)
- KB pl-pressure#15: "hocam üst katta su kesiliyor hidrofor" → [windows] (beklenen low-pressure)
- KB pl-pressure#16: "üst katta su kesiliyo hidrofor" → [] (beklenen low-pressure)
- KB pl-pressure#17: "üst katta su kesiliyor hdrofor" → [] (beklenen low-pressure)
- KB pl-pressure#18: "üst katta su kesiliyor hidrofor yardımcı olur musun" → [] (beklenen low-pressure)
- KB pl-frozen#05: "Brular dondu su gelmiyor" → [low-pressure] (beklenen frozen-pipe)
- KB pl-frozen#10: "balkondaki su sayacı buz tutt" → [] (beklenen frozen-pipe)
- KB wg-dishwasher#06: "Bulaşık makinesi yıkamıyr" → [] (beklenen dishwasher)
- KB wg-dishwasher#17: "bulasik makinesi su bosltmiyor altinda su kaliyor" → [] (beklenen dishwasher)
- KB wg-dishwasher#19: "bulaşık makinesi altta su bırakıyor ve kokuyor" → [] (beklenen dishwasher)
- KB wg-dishwasher#20: "bulasik makinesi altta su birakiyor ve kokuyor" → [] (beklenen dishwasher)
