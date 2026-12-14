# Kalite kapısı (herkese açık sayfalar)

`npm run test:quality` production build'i Supabase anahtarı olmadan başlatır ve şunları denetler:

| Dosya | Kontrol | Motor |
|---|---|---|
| `layout.spec.ts` | 14 genişlikte (320–2560 px) yatay taşma, taşan öğe adı, kırık görsel, kesilen form alanı, metni taşan düğme/başlık, 24 px'ten küçük dokunma alanı, sabit alt öğenin altında kalan içerik, tek h1, konsol ve hydration hatası, CLS ≤ 0,1 | Chromium, Firefox, WebKit |
| `links-a11y.spec.ts` | Kırık iç bağlantı; telefonda ve masaüstünde WCAG 2.1 AA (axe-core) | Chromium |
| `visual.spec.ts` | Onaylı temel görüntülerle piksel karşılaştırması | Chromium |

Üçüncü taraf istekleri engellenir; sonuç her ortamda aynıdır. Oturumlu müşteri, usta ve admin ekranları
`e2e/responsive-accessibility.spec.ts` ile izole yerel Supabase üzerinde aynı denetimden geçer.

## Görsel temel görüntüyü güncellemek (yalnızca bilinçli tasarım değişikliğinde)

Temel görüntüler **kendiliğinden kabul edilmez** (`updateSnapshots: "none"`). Bir tasarım değişikliği
bilerek yapıldıysa:

1. CI'daki `ui-quality` işi başarısız olur ve `ui-quality-evidence` çıktısında beklenen/gerçek/fark görüntüleri bulunur.
2. Fark görüntüleri gözle incelenir; değişiklik isteniyorsa yerelde (Linux, CI ile aynı Playwright sürümü)
   `npm run build && npm run test:quality:update-baseline` çalıştırılır ya da CI'daki gerçek görüntüler
   `tests/quality/__screenshots__/chromium/` altına kopyalanır.
3. Yeni temel görüntüler ayrı bir commit'te, PR açıklamasında hangi tasarım değişikliği için güncellendikleri yazılarak gönderilir ve gözden geçirmeden sonra birleştirilir.
