# FUWU — Yapay Zekâ Entegrasyonu Araştırma ve Uygulama Raporu (23 Aralık 2026)

Bu rapor üç şeyi birbirinden ayırır: **DOĞRULANMIŞ** (kaynağı okunmuş, bağlantısı verilmiş), **VARSAYIM**
(mantıklı ama ölçülmemiş) ve **UYGULANMIŞ** (kodda, izole ortamda test edilmiş). Test edilmeyen hiçbir şey
"tamamlandı" olarak gösterilmez. Ders müfredatları "alınmış" gibi değil, erişilebilen açık sayfalar üzerinden
okunmuştur; erişilemeyenler (MIT Sloan ücretli programları, DeepLearning.AI kapalı içerikleri, Microsoft/Google
sertifika müfredatlarının tamamı) **okunmadı** ve bu rapora dayanak olarak kullanılmadı.

## 1. Kaynaklar (okunanlar)

| Kaynak | Ne alındı | Bağlantı |
|---|---|---|
| Harvard CS50 AI (müfredat) | Arama, bilgi temsili, belirsizlik/Bayes, optimizasyon, öğrenme, sinir ağları, dil (n-gram, Naive Bayes, tf-idf, word2vec, transformer) — Fuwi'nin kural katmanı "bilgi temsili + tf-idf benzeri eşleştirme" bölümüne oturur | https://cs50.harvard.edu/summer/ai/2026/syllabus/ |
| Berkeley LLM Agents (CS294/194-196, F24) ve Agentic AI (F25) | Ajan = LLM + akıl yürütme + araç kullanımı + geri getirme + bellek + geri bildirim; dağıtımdaki riskler: hatalı akıl yürütme, düşmanca saldırı, özel veri sızıntısı, insan-ajan etkileşimi; ajan değerlendirmesi ayrı bir disiplin | https://rdi.berkeley.edu/llm-agents/f24 · https://rdi.berkeley.edu/agentic-ai/f25 |
| OpenAI Structured Outputs & Function Calling | JSON Şema'ya tam uyum; uygulama yine de red, eksik yanıt ve iş kuralı doğrulaması yapmalı; "araçlara bağlıyorsan function calling, kullanıcıya yapılandırılmış cevap veriyorsan response_format"; prompt_cache_key ile önbellek | https://developers.openai.com/api/docs/guides/structured-outputs · https://developers.openai.com/api/docs/guides/function-calling |
| Supabase Vector / Hybrid Search | pgvector ile aynı veritabanında anlamsal arama; tsvector + pgvector RRF ile hibrit arama; Edge Functions'ta ücretsiz `gte-small` gömme modeli | https://supabase.com/docs/guides/ai/hybrid-search · https://supabase.com/docs/guides/ai/semantic-search |
| Airbnb Trust mühendisliği | Risk sistemi: önce basit sezgisel kurallar ve anomali tespiti, veri birikince ML; "hedefli sürtünme" (yalnızca riskliye ek doğrulama); dolandırıcılar tekrar eden kalıplar gösterir | https://medium.com/airbnb-engineering/architecting-a-machine-learning-system-for-risk-941abbba5a60 · https://medium.com/airbnb-engineering/fighting-financial-fraud-with-targeted-friction-82d950d8900e |
| Urban Company mühendisliği | Partner arama → tercih motoru (müşteri-partner geçmişi) → kapasite; yeniden rezervasyonda "tercih edilen partner"; müşteri takdirini NLP ile bulma; LLM'lerle gerçek zamanlı karar | https://medium.com/uc-engineering/migration-from-an-offline-to-a-real-time-capacity-engine-f1307c725760 · https://medium.com/uc-engineering/enabling-platform-stickiness-through-rebooking-ebafecb82cb4 · https://medium.com/uc-engineering/tagged/data |
| Thumbtack (2026) | Aramayı yapay zekâ ile "önce teşhis, sonra uygun usta" akışına çevirdi; metin + fotoğraf girişi | bkz. docs/ai/AI_ARCHITECTURE.md (22 Aralık eki) |
| TÜİK 2026 Hanehalkı Bilişim | İnternet %92,3, WhatsApp %90 — esnaf personası için iletişim kanalı gerçeği | docs/ux/PERSONA_AUDIT_2026-12-23.md |

Okunmayanlar (dürüstlük): Stanford CS224N/CS229 ders notları bu turda açılmadı (kavramsal içerik CS50 AI ile
örtüşür; gerekirse sonraki turda); Vercel AI SDK dokümanı okunmadı çünkü FUWU OpenAI/Anthropic SDK'larını doğrudan
kullanıyor ve yeni çerçeve eklemek "gereksiz framework" kuralına takılır.

## 2. Mevcut sistem denetimi (14 özellik)

| # | Özellik | Durum | Nerede | Not |
|---|---|---|---|---|
| 1 | Fotoğraftan arıza analizi | VAR, canlıda BLOCKED | `/api/ai-assistant/analyze` (görsel girdi) | OpenAI kredisi bitik, Anthropic anahtarı geçersiz → yalnızca kural katmanı |
| 2 | Doğal dilde ihtiyaç anlama | VAR | kural katmanı + model | kategori %97,1 (sentetik set) |
| 3 | Akıllı usta–müşteri eşleştirme | VAR | `assistant-match.ts` | saat, puan, fiyat, yakınlık, tercih, bütçe |
| 4 | Konum/uzmanlık/müsaitlik/performans önerisi | VAR + **UYGULANDI: tercih edilen usta** | aynı | tamamlanmış siparişi olan usta +0,2 ve "Daha önce çalıştığın usta" gerekçesi (Urban Company tercih motoru) |
| 5 | Tahmini fiyat ve süre | KISMİ | katalog sabit fiyat + `duration_minutes` | Fuwi fiyat uydurmaz; süre kartta gösterilmiyor (sonraki tur) |
| 6 | Müşteri destek asistanı | VAR | `fuwu-knowledge.ts` | ödeme, iptal, bahşiş, kapı kodu… |
| 7 | Ustalara özel asistan | **UYGULANDI** | `provider-brief.ts`, `ProviderBriefPanel` | sipariş ekranında olası nedenler, önce bak, müşteriye sor, malzeme, fiyatı etkileyenler, müşteriye sade cümle; kural tabanlı |
| 8 | Sahte profil / şüpheli işlem | **UYGULANDI (kural)** | `admin_trust_signals` RPC + `risk-signals.ts` | aynı telefon ikinci hesap, çoklu başvuru, boş başvuru, çok iptal (müşteri/usta), paylaşılan adres, anında "iş bitti", ek ücret şişirme, yeni hesaptan yorum, siparişsiz yorum |
| 9 | Dolandırıcılık ve risk analizi | **UYGULANDI (kural)** | `/admin/ai#guven` | otomatik yaptırım yok; karar adminde (human-in-the-loop) |
| 10 | Yorum ve memnuniyet analizi | **UYGULANDI (kural)** | `review-analysis.ts` | duygu, 6 tema, takdir adayı, işaretler (iletişim paylaşımı, platform dışı, hakaret, tehdit, puan–metin çelişkisi) |
| 11 | Akıllı randevu/operasyon | KISMİ | slot motoru, tercih penceresi | kapasite/paketleme (UC bin-packing) pilot ölçeğinde gereksiz |
| 12 | Admin AI destekli karar | VAR + genişledi | `/admin/ai` | geri bildirim kuyruğu + güven sinyalleri + yorum analizi |
| 13 | Çok dilli | VAR | TR/EN/AR/RU | kapsam dışı metinleri 4 dilde |
| 14 | Uluslararası ölçek | VARSAYIM | — | ilçe/katalog modeli şehir bağımsız; para birimi TRY sabit (check constraint) — açılması migration ister |

## 3. Teknoloji kararları (maliyet / performans)

| Karar | Seçim | Gerekçe | Durum |
|---|---|---|---|
| RAG geri getirme | Şimdilik regex + belirti puanlama (hit@3 %86,7) | 42 kayıtlık bilgi tabanında vektör arama ölçülebilir kazanç vermez; gömme maliyeti ve ek tablo gerektirir | VARSAYIM; KB 200+ kayda çıkınca pgvector hibrit (tsvector+RRF) planı hazır, Edge Functions `gte-small` ile gömme ücretsiz |
| Yapılandırılmış çıktı | JSON Şema (`assistant-schema.ts`) + sunucu tarafı doğrulama | OpenAI dokümanı: şema uyumu garanti, iş kuralı doğrulaması uygulamada | UYGULANMIŞ (mevcut) |
| Model yönlendirme | OpenAI birincil, Anthropic yedek, kural katmanı son çare; devre kesici | kesinti ve kota için; Berkeley "ajan riskleri" | UYGULANMIŞ (mevcut) |
| Fine-tuning | Yok | gerçek etiketli veri yok; sentetik veriyle fine-tune yanıltıcı | DOĞRULANMIŞ karar |
| Dolandırıcılık | Kural motoru | Airbnb: önce sezgisel kural, veri birikince ML | UYGULANMIŞ |
| Yorum analizi | Kural + modelle zenginleştirme noktası | UC: takdiri NLP ile bulma; model yokken sözlük | UYGULANMIŞ (kural) |
| Çerçeve | Vercel AI SDK eklenmedi | çalışan SDK'lar var; "gereksiz framework" kuralı | DOĞRULANMIŞ karar |
| Ajan/MCP | Eklenmedi | FUWU'da araç çağırma ihtiyacı tek: katalog eşleştirme; bunu sunucu zaten yapıyor; ajan döngüsü maliyet ve risk ekler | VARSAYIM (ileride: ustaya takvim/yol asistanı) |

## 4. Güvenlik ve gizlilik (bu turda doğrulananlar)

- Yeni iki RPC `SECURITY DEFINER`, `search_path=''`, gövdede/WHERE'de `current_user_is_admin()`; müşteri ve anon için
  `forbidden` / `permission denied` (trust-db-checks ile doğrulandı). Definer matrisine kaydedildi.
- Risk RPC'si metin, telefon, adres döndürmez (adres yalnızca md5 anahtarı). Yorum RPC'si metin döndürür ama yalnızca admin.
- Müşteri sipariş metni ustaya Fuwi notu için modele **gönderilmez** (kural tabanlı).
- Tercih edilen usta araması yalnızca oturumlu müşterinin kendi `commerce_orders` kayıtları (RLS) üzerinden.

## 5. Test ve ölçüm

| Kapı | Sonuç |
|---|---|
| typecheck, lint | PASS |
| unit (545 + 15 yeni) | PASS |
| security, mock | PASS |
| migration zinciri + trust-db-checks (118 migration, 81 kontrol) | PASS |
| ai:eval (1421 satır) | kategori %97,1 · kritik %97,6 · yanlış kritik %0,4 · kapsam dışı %97,9 · enjeksiyon %98,2 · KB hit@3 %86,7 · şema %100 |
| build | PASS |
| e2e, ui-quality | CI'da (PR) |
| Canlı model davranışı | BLOCKED (kredi) |
| Risk kurallarının gerçek veride doğruluğu | ÖLÇÜLMEDİ — pilot verisi yok; admin kararlarıyla birikecek |

## 6. Üretime hazırlık özeti

Hazır: kural tabanlı güven katmanı, usta notu, tercih edilen usta, admin paneli. Kurucuya bağlı: OpenAI kredisi ve
Anthropic anahtarı (fotoğraf analizi + model zenginleştirme), ilk gerçek usta onayları. Sonraki tur adayları:
süre tahmini kartta, yorum analizinin usta profilinde "takdir" rozeti, KB büyüyünce pgvector hibrit arama,
ustaya takvim/yol asistanı.
