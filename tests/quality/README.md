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

Temel görüntüler **kendiliğinden kabul edilmez** (`updateSnapshots: "none"`) ve yalnızca CI'daki Chromium'da
üretilir (yerel makinede yazı tipi işleme farkı sahte alarm üretir).

1. Değişikliğin bulunduğu dalı `gorsel-temel/<ad>` adıyla ayrıca push et (`git push origin HEAD:gorsel-temel/<ad>`).
2. `UI visual baseline` iş akışı build alır, temelleri üretir ve **yalnızca o dala** commit eder.
3. O commit'teki görüntüleri gözle incele (GitHub'da dosya farkı görsel olarak gösterilir). Doğruysa commit'i
   asıl dala al (`git merge origin/gorsel-temel/<ad>`); PR açıklamasına hangi tasarım değişikliği için olduğunu yaz.
4. `ui-quality` işi yeni temellerle yeşile döner.
