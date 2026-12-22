# Fuwi Bilgi Tabanı

Kaynak kod: `src/lib/ai/knowledge/`. Sürüm 2026-12-22. 10 kategori, 42 arıza kaydı, 51 kavram, 29 kaynak.

## Yapı (her arıza kaydı)

| Alan | İçerik |
|---|---|
| title, patterns, symptoms | Kullanıcının anlatacağı belirtiler; desenler sadeleştirilmiş metinde (Türkçe karaktersiz, konuşma dili normalize) aranır |
| causes, differentials | Olası nedenler ve benzer belirtileri ayıran ipuçları |
| risk, emergency | LOW / MODERATE / HIGH / CRITICAL; CRITICAL kayıtlar `emergency: true` (satın alma akışından önce uyarı) |
| questions | Yerinde sorulacak en faydalı 2–3 soru |
| safeChecks | Kullanıcının güvenle yapabileceği, geri alınabilir, aletsiz kontroller |
| proOnly | Yalnızca ustanın yapacağı işler (pano içi, gaz, cihaz içi, yük taşıyan yapı) |
| materials, scope | Kullanılan malzeme ve hizmetin kapsamı |
| priceFactors | Fiyatı etkileyen değişkenler — **rakam yok** |
| afterChecks | İş sonrası kabul kriterleri |

## Kategoriler ve kayıtlar

- **Tesisat** (plumbing): gaz kokusu (CRITICAL), boru patlaması/su baskını (CRITICAL), lavabo/batarya kaçağı, gider tıkanıklığı, klozet/rezervuar, düşük basınç, gizli kaçak/fatura, donmuş boru
- **Elektrik** (electric): sigorta/kaçak akım atması, elektrik yok, priz ısınma/yanık (yanık koku + kıvılcım CRITICAL), lamba/avize/anahtar, cihaz için ayrı hat, zil/diyafon, çarpılma (CRITICAL)
- **Klima & beyaz eşya** (white_goods): kombi (basınç, hata kodu, petek), şofben/termosifon, klima soğutmuyor, klima su damlatıyor, klima montaj/bakım, çamaşır, bulaşık, kurutma, buzdolabı, fırın/ocak/aspiratör
- **Çilingir** (locksmith): kapıda kalma (içeride çocuk → CRITICAL tetikleyici), kilit/barel değişimi
- **Temizlik** (cleaning): ev/ofis, taşınma/inşaat sonrası, halı/koltuk, cam, küf
- **Boya** (painting): ev boyası, duvar onarımı (çatlak/leke; yapısal çatlak ayrımı)
- **Mobilya** (furniture): montaj, duvara asma (TV/korniş/ayna)
- **Nakliye** (moving): evden eve
- **Havuz & bahçe** (pool_garden): havuz bakımı, bahçe
- **Tadilat** (renovation): banyo/mutfak, derz/silikon, zemin

## Acil durum tetikleyicileri (kategoriye özgü, genel listeye ek)

gaz kokusu/kaçağı · boru patlaması, su baskını · pano/priz/kablo yanma-duman-kıvılcım · yanık/plastik kokusu + elektrik aksamı · elektrik çarpması · kombi/şofben duman-alev-is kokusu, karbonmonoksit şüphesi · içeride çocuk/yaşlı mahsur · kolon/kiriş çatlağı · havuz kimyasalı dökülmesi

## Kaynak politikası

Her kategori `sources` taşır: başlık, (varsa) adres, erişim tarihi, güvenilirlik (resmi | uretici | meslek-standardi | uzman-derleme). Telif korumalı metin kopyalanmaz; bilgi özetlenir. "FUWU uzman derlemesi" kayıtları saha notudur ve **uzman imzası beklemektedir** (bkz. AI_TRAINING_STRATEGY › insan incelemesi).

## Güncelleme kuralları

1. Yeni kayıt: tüm zorunlu alanlar; unit test (`tests/unit/fuwi-knowledge-base.test.ts`) içerik kurallarını doğrular (fiyat rakamı yok, tehlikeli talimat yok, CRITICAL → emergency).
2. Her değişiklikte `KNOWLEDGE_VERSION` ve `FUWI_PROMPT_VERSION` artar; `npm run ai:eval` çalıştırılır; rapor commit'e girer.
3. Eskiyen bilgi: kaynak `accessed` tarihi 12 ayı geçen kategoriler admin panelinde uyarı adayıdır (yapılacak).

## Küçük işler (23 Aralık)

`src/lib/ai/small-jobs.ts` — bilgi tabanının "kendin yapabilirsin" katmanı. 9 kayıt: bulb, showerhead, combi-topup,
washer-intake, fridge-noise, radiator-bleed, slow-drain, door-squeak, high-bill. Her kayıtta `unless` (riskli belirti
varsa devre dışı) ve `callPro` (ustaya ne zaman bırakmalı) zorunludur. Kaynak: üretici kılavuzları ve FUWU güven ilkesi;
hiçbir kayıt pano, gaz, cihaz içi ya da yüksekte çalışma içermez.
