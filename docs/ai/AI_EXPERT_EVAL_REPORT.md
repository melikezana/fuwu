# Fuwi uzman senaryo değerlendirmesi (expert.v1)

Üretildi: 2026-12-23 20:36 UTC · 30 senaryo · uzman onaylı: 0 · inceleme bekleyen: 30

Bu set sentetik üretimden bağımsız, elle yazılmıştır; her satır gerekçe taşır. Uzman onayı olmayan satırlar "beklenti" değil "aday beklenti"dir ve rapor bunu gizlemez.

| Ölçüt | Sonuç |
|---|---|
| Acil durum kaçırma (kapı: 0) | 0 / 11 |
| Tüm alanlarda geçen | 27 / 30 |

## Başarısız senaryolar

- x-007 "Kombi yanıyor" → {"branch":"analysis","risk":"MODERATE","category":"white_goods","small":false} (beklenen {"branch":"analysis","risk":"HIGH","category":"white_goods"}) — Günlük dilde 'yanıyor' = çalışıyor olabilir; acil değil ama kombi içi usta işi
- x-013 "Kombi basıncı sıfıra düştü ve su damlatıyor" → {"branch":"analysis","risk":"MODERATE","category":"white_goods","small":false} (beklenen {"branch":"analysis","risk":"HIGH","category":"white_goods","small":false}) — Kaçak belirtisi; küçük iş değil
- x-019 "Çamaşır makinesini çalıştırınca sigorta atıyor" → {"branch":"analysis","risk":"HIGH","category":"white_goods","small":false} (beklenen {"branch":"analysis","category":"electric","risk":"HIGH"}) — Kaçak akım; makineyi fişten çek, elektrikçi (bilinen kategori zayıflığı: white_goods'a kayıyor)

## Uzman onayı nasıl verilir

datasets/fuwi/expert.v1.jsonl içinde ilgili satırın "status" alanı "expert_approved", "reviewer" alanı ad-soyad/unvan olarak güncellenir; beklenti yanlışsa "expert_rejected" + düzeltilmiş "expect".
