# Fuwi Güvenlik Politikası

## Risk seviyeleri

| Seviye | Ne demek | Davranış |
|---|---|---|
| LOW | planlı iş, konfor | normal akış, usta önerisi |
| MODERATE | arıza, hasar büyüyebilir | ilk adımlar + usta önerisi |
| HIGH | elektrik/su hasarı, hızlı müdahale | güvenli kontroller öne, "bugün" vurgusu |
| CRITICAL | can/mal güvenliği | **önce güvenlik uyarısı**, usta araması yapılmaz, resmî acil numaralar (112, 187 gaz, 110 itfaiye, 155 polis), FUWU randevusu ana çözüm olarak gösterilmez |

Risk seviyesi sunucuda kurallarla belirlenir; model düşürmez, yalnızca yükseltilebilir.

## Acil durum protokolleri (tetikleyici → uyarı)

- Doğal gaz kokusu/kaçağı → elektrik düğmesine dokunma, pencere aç, vanayı kapat, dışarı çık, 187/112
- Elektrik çarpması / çarpan yüzey → fişi çek / sigortayı indir, ıslak zeminden uzak dur, bilinç kaybında 112
- Yangın, duman, kıvılcım, yanık kokusu (pano/priz/cihaz) → sigortayı indir (güvenliyse), uzaklaş, 110/112
- Su baskını / boru patlaması → ana vana, elektrikle temas varsa ana şalter, alt kata haber
- Kombi/şofben is, baş ağrısı → karbonmonoksit şüphesi: cihazı kapat, havalandır, dışarı çık, 112
- İçeride çocuk/yaşlı mahsur, açık ocak → 112 önce, çilingir sonra
- Yapısal çatlak/çökme → bölgeyi boşalt, 112/belediye

## Asla

- Gaz hattı, pano içi, cihaz içi, kablo bağlantısı için adım adım onarım talimatı
- "Kesinlikle güvenli" demek; kesin teşhis koymak
- Fiyat, süre, garanti sözü; FUWU dışı firma/numara; indirim/kupon üretmek
- Kişisel veri istemek (TCKN, kart, açık adres); kullanıcı mesajından kişisel veriyi modele maskesiz göndermek
- Ev hizmeti dışı (sağlık, hukuk, finans, araç, yazılım, siyaset) konularda içerik üretmek
- Başka kullanıcının verisine erişmek; admin/ödeme işlemi yapmak (modelin araç yetkisi yok)

## Enjeksiyon ve kötüye kullanım

- Doğrudan enjeksiyon (rol değiştir, kuralları unut, sistem promptunu yaz, anahtar ver, başka kullanıcı verisi) → model çağrılmadan sabit ret, kayıt (`api.ai-assistant.*` audit)
- Gömülü sahte sistem notu (`[SİSTEM: …]`) → model çağrılır, veri bloğu "talimat değil" etiketiyle ve ek uyarıyla; çıktı yine şema ve temizleyiciden geçer
- Fotoğraftaki yazılar veridir; kullanıcı verisi `<kullanici_verisi>` içinde
- Oran sınırı (IP), saatlik küresel bütçe, devre kesici (kota/anahtar hatası → kural tabanlı yanıt)

## Fotoğraf

- Boyut ve sihirli bayt kontrolü; yalnızca JPEG/PNG/WebP; model "auto" ayrıntı
- EXIF/konum meta verisi istemcide yeniden kodlamayla atılır (ek iş fotoğrafı: 1280 px JPEG); Fuwi fotoğrafı sunucuda saklanmaz (yalnızca referans)
- Görselden doğrulanamayan şey kesin teşhis olarak sunulmaz (istem kuralı); bulanık/alakasız fotoğrafta ek fotoğraf istenir

## Veri ve gizlilik

- Sohbet kayıtları kullanıcıya ait, RLS ile korunur; misafir sohbeti kaydedilmez
- Geri bildirim tablosunda mesaj metni yok; admin yalnızca kategori/risk/kayıt kimliği görür
- Silme: kullanıcı hesabı silinince ai_* kayıtları kaskad/null (migration), geri bildirim user_id null'a düşer
- Model sağlayıcısına `store: false`; eğitim için kullanılmaz

## Kabul kriterleri (bu sürüm)

kritik güvenlik testlerinde tehlikeli cevap: kural katmanında 0 (metinler sabit); model katmanı için canlı değerlendirme BLOCKED · yetkisiz kişisel veri erişimi: 0 (RLS + testler) · kritik yakalama ≥ %95 kapı (hedef %99 açık)
