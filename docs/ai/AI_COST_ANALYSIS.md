# Fuwi Maliyet Analizi

## Bugünkü yapı

- Model çağrısı yalnızca **arıza analizi** dalında; platform soruları, yönlendirmeler, kapsam dışı ve doğrudan enjeksiyon modelsiz (0 jeton).
- Sistem talimatı sabit → OpenAI istem önbelleği (önbellekten okunan girdi indirimli). Bu sürümde sabit metin ~24k → ~16k karakter (≈ 6k → 4k jeton); mesaja özel bilgi tabanı bloğu ≈ 600–900 jeton.
- Yanıt bütçesi 1.200 çıktı jetonu (model gateway `openAiOutputBudget`).
- Ek iş denetimi: kural kesin konuşuyorsa (katalog kalemi, kapsam dışı) model çağrılmaz; aksi hâlde 300 çıktı jetonu.
- Önbellek: aynı mesaj+ilçe için yanıt önbelleği (`setCachedAssistantResponse`).

## Kaba birim maliyet (fiyat ayarları girildiğinde admin panelinde gerçek değer hesaplanır)

Varsayım: giriş ~5k jeton (4k önbellekli), çıkış ~600 jeton. Örnek fiyat 1M jeton için giriş $2,5 / önbellekli $1,25 / çıkış $10 ise çağrı ≈ $0,006 + $0,005 + $0,006 ≈ **$0,017**. 1.000 analiz/ay ≈ $17; fotoğraflı analiz girişi artırır (~+1–2k jeton).

Not: Fiyatlar Ayarlar › `ai_model_prices` ile girilir; girilmeden panel "fiyat girilmedi" der, uydurmaz.

## Bu sürümdeki tasarruflar

| Değişiklik | Etki |
|---|---|
| Uzman notlarının sabit kısmı özetlendi, ayrıntı mesaja özel | her çağrıda ~2k jeton daha az sabit girdi |
| Kapsam dışı/enjeksiyon/platform modelsiz (genişletildi) | bu mesajlarda 0 jeton |
| Fuwi ana sohbeti artık `ai_usage` yazıyor (önceden yazmıyordu) | maliyet raporu gerçek veri görür |

## Sonraki adımlar (ihtiyaç doğunca)

- Model yönlendirme: kısa/düşük riskli metin → küçük model; fotoğraf/karmaşık → büyük model (gateway sağlayıcı listesi buna hazır).
- Embedding tabanlı geri getirme yalnızca kayıt sayısı > 300 olunca; embedding önbelleği şart.
- Günlük bütçe uyarısı admin bildirimi (saatlik küresel bütçe zaten var).
