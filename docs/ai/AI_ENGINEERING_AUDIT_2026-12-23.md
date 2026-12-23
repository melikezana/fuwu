# FUWU — Bağımsız AI Mühendislik Denetimi (23 Aralık 2026)

Referans: main `ae1cdcb` (denetim bu commit üzerinde yapıldı; düzeltmeler `ai-denetim` dalında). Yöntem: statik kod
okuması + tekrarlanabilir testler (birim, güvenlik, kural değerlendirmesi, migration zinciri). Satır numaraları
düzeltme sonrası dosya durumuna göredir. Durum sözlüğü: **DÜZELTİLDİ** (kod + test bu PR'da) · **ÖNERİ** (kod
değişmedi, yol haritası) · **KURUCU** (yalnızca kurucu yapabilir) · **BLOCKED** (ölçülemedi, nedeniyle).

Dayanak alınan kaynaklar: OpenAI Structured Outputs ("şema uyumu garanti, red/eksik yanıt/iş kuralı doğrulaması
uygulamada"), Berkeley LLM Agents (ajan riskleri: hatalı akıl yürütme, saldırı, veri sızıntısı; değerlendirme ayrı
disiplin), Supabase hibrit arama, Airbnb Trust (kural → model), docs/ai/AI_RESEARCH_2026-12.md'deki bağlantılar.

## Özet kararı

**Canlıya hazır mı?** Kural ve güvenlik katmanı için **evet** (kritik güvenlik testleri yeşil: acil durum kaçırma 0/11
uzman setinde, 0 tehlikeli talimat, enjeksiyon %98,2). Model katmanı için **BLOCKED**: OpenAI kredisi ve Anthropic
anahtarı olmadan canlı model davranışı ölçülemedi; "model katmanı üretime hazır" ifadesi bu raporda yoktur.

| # | Bulgu | Önem | Durum |
|---|---|---|---|
| A-01 | OpenAI kredi/kota hatası | Yüksek (işlev) | KURUCU + DÜZELTİLDİ (bildirim) |
| A-02 | Anthropic 401 | Yüksek (işlev) | KURUCU + DÜZELTİLDİ (bildirim) |
| A-03 | Canlı rota ile kural hattının karar sırası farklı | Yüksek (güvenlik) | DÜZELTİLDİ |
| A-04 | CRITICAL risk ile urgency tutarsız | Yüksek (güvenlik) | DÜZELTİLDİ |
| A-05 | Acil durum her yönlendirmeden önce değil | Yüksek (güvenlik) | DÜZELTİLDİ |
| A-06 | Gevşek boolean dönüşümü | Orta | DÜZELTİLDİ |
| A-07 | Fotoğraf analiz edilemeyince sessiz kalınıyor | Orta (şeffaflık) | DÜZELTİLDİ |
| A-08 | Fotoğraf kişisel verisi (EXIF/konum) | Orta (gizlilik) | DÜZELTİLDİ |
| A-09 | Kural tabanlı yedek yanıt şeffaf değil | Orta | DÜZELTİLDİ |
| A-10 | Gecikme/hata oranı ölçülmüyor | Orta (LLMOps) | DÜZELTİLDİ |
| A-11 | Sentetik setten bağımsız uzman senaryoları yok | Orta | DÜZELTİLDİ (set) + KURUCU (uzman onayı) |
| A-12 | Bilgi tabanı / RAG / bağlam mühendisliği | Düşük (şimdilik) | ÖNERİ |

## A-01 / A-02 — Sağlayıcı hataları

- Kanıt: `operations_health_checks` satırları `ai_openai` ("Kredi ya da kota bitmiş", 22 Aralık 20:04 UTC) ve
  `ai_anthropic` (401). Sınıflandırma: `src/lib/ai/health.ts:44-48` (`describeAiFailure`).
- Sorun: Arıza yalnızca Admin › Sistem Sağlığı sayfasına yazılıyordu (`src/app/admin/marketplace/page.tsx:48`);
  kurucu bakmazsa Fuwi günlerce kural modunda kalır.
- Düzeltme: `src/lib/ai/health.ts:94-104` — kalıcı arızaya (kredi, anahtar, izin, model) geçişte `notifyAdmins`
  ile tek seferlik "Fuwi yapay zekâ kapalı" bildirimi (zil + push); aynı arıza için tekrar gönderilmez.
- Test: `tests/unit/ai-health.test.ts` (sınıflandırma), bildirim yolu kod incelemesi; canlı push BLOCKED (anahtar).
- Kalan: Kredi yükleme ve anahtar yenileme kurucu işi. Önerilen: Vercel ortam değişkeni için ikinci (yedek) OpenAI
  projesi anahtarı ve aylık bütçe uyarısı (sağlayıcı panelinde).

## A-03 / A-05 — Karar sırası (canlı rota ≠ kural hattı; acil durum geç geliyordu)

- Sorun (ae1cdcb): `route.ts` sırası injection → intent → platform → out_of_scope → model/kural; acil sinyal yalnızca
  model/kural dalında `applySafetyOverrides` ile uygulanıyordu. "Gaz kokusu var ama usta bul" → intent dalı
  ("Ne iş var?"), "arabamın garajında gaz kokusu" → vehicle kapsam dışı, "gaz kokuyor ödeme nasıl" → platform cevabı.
  `src/lib/ai/eval/pipeline.ts` ise acil durumu platform/out_of_scope'tan önce alıyordu ama intent'ten sonra.
- Düzeltme: `route.ts:1009` `emergencyFirst = includesEmergencySignal(parsedRequest)`; intent (`:1011`), platform
  (`:1020`) ve out_of_scope (`:1024`) dalları `!emergencyFirst` ile kapılı. `pipeline.ts:27-29` aynı sıra.
  `fallback-analysis.ts:209` "mahsur kaldım / asansörde kaldım" tetikleyicisi eklendi (uzman senaryosu x-026).
- Test: `tests/security/ai-audit-2026-12.test.ts` "A-05" (kaynak sırası + 5 cümle), `tests/ai-eval/fuwi-expert.eval.test.ts`
  (acil kaçırma 0/11).

## A-04 — CRITICAL risk ile urgency tutarsızlığı

- Sorun: `riskLevelFor` (`src/lib/ai/knowledge/index.ts:81-87`) bilgi tabanı eşleşmesinden CRITICAL dönebiliyordu;
  model/kural `urgency` "low" bırakınca `providerSearchRecommended=true` kalıyor, satın alma kartları gösteriliyordu.
- Düzeltme: `route.ts:767-770` `withRiskLevel`: CRITICAL ⇒ `urgency="emergency"`, `professionalNeeded=true`,
  `providerSearchRecommended=false`, acil mesaj zorunlu. Arayüz `urgency==="emergency"` görünce yalnızca acil kartı basar
  (`FuwiEntry.tsx:309`), eşleştirme `recommendCatalogServices` acilde boş döner (`route.ts:1232`).
- Test: "A-04" bloğu (3 cümle CRITICAL ⇒ emergency).

## A-06 — Gevşek boolean

- Sorun: `assistant-schema.ts` `Boolean(value.professionalNeeded)` → `"false"` metni **true** oluyordu.
- Düzeltme: `strictBoolean` (`assistant-schema.ts:183`) yalnızca true/false ve "true"/"false"; belirsizde güvenli
  varsayılan (usta gerekli=true, usta araması=false). OpenAI Structured Outputs şema uyumunu garanti etse de
  dokümanın kendi uyarısı: "iş kuralı doğrulamasını uygulama yapar".
- Test: "A-06" bloğu.

## A-07 / A-09 — Şeffaflık

- Sorun: Model düşünce kural katmanı cevap veriyor (`route.ts:1106-1150`), kullanıcı bunu görmüyordu; fotoğraf
  gönderildiyse sessizce yok sayılıyordu.
- Düzeltme: API `imageIgnored` alanı (`route.ts:1139`), arayüz notu 4 dilde (`FuwiEntry.tsx:308`, `i18n.ts`
  `degradedNote`/`imageIgnored`). Responsible AI ilkesi: yapay zekâ beyanı ve sınırları kullanıcıya açık.
- Test: "A-07/A-09" bloğu.

## A-08 — Fotoğraf kişisel verisi

- Durum (iyi): görsel sunucuda saklanmıyor; yalnızca hash referansı (`route.ts:529`); boyut sınırı; modele
  `<kullanici_verisi>` bloğu içinde gidiyor.
- Sorun: `ImageUploader.tsx` `resizeImage` yeniden kodlanmış dosya büyükse **özgün dosyayı** gönderiyordu → EXIF
  (GPS konumu, cihaz) modele sızabilirdi.
- Düzeltme: `ImageUploader.tsx:105` her zaman yeniden kodlanmış (EXIF'siz) dosya.
- Kalan (ÖNERİ): sunucu tarafı ikinci savunma (EXIF soyma) için ek bağımlılık gerekir (sharp); şimdilik istemci
  savunması + "görsel saklanmaz" politikası. KVKK: fotoğraf "arıza görseli" amacıyla işlenir, saklanmaz; gizlilik
  metnine bu cümle eklenmeli (hukuki metin kurucu onayı).

## A-10 — Gecikme, hata oranı, maliyet, kalite

- Sorun: `ai_usage` yalnızca başarılı çağrı jetonlarını tutuyordu; p50/p95 gecikme, hata oranı, yedek moda düşüş
  ölçülemiyordu.
- Düzeltme: migration `20261223300000_ai_usage_latency.sql` (`latency_ms`, `outcome`, `error_code`,
  `admin_ai_latency_summary`); `route.ts:659,676,690,706,1113` ok/error/timeout/fallback kayıtları; Admin › Yapay Zekâ
  "Gecikme p50/p95 · hata · düşüş" satırı; maliyet özeti yalnızca başarılı çağrıları sayar.
- Çıktı kalitesi: 👍/👎 geri bildirimi (mevcut) + uzman seti (A-11). Modelli kalite ölçümü BLOCKED.
- Test: trust-db-checks "AI latency" (RLS/forbidden, check kısıtı), "A-10" bloğu.

## A-11 — Uzman doğrulamalı senaryolar

- Eklendi: `datasets/fuwi/expert.v1.jsonl` (30 elle yazılmış senaryo; her biri gerekçeli; `status:
  needs_expert_review`). Kapı: acil durum kaçırma = 0 (`tests/ai-eval/fuwi-expert.eval.test.ts`). Rapor:
  `docs/ai/AI_EXPERT_EVAL_REPORT.md`.
- Dürüstlük: ben lisanslı elektrik/tesisat uzmanı değilim; beklentiler "aday"dır. 3 senaryo raporda açık FAIL:
  x-007 ("kombi yanıyor" MODERATE, beklenti HIGH tartışmalı), x-013 (sıfır basınç + damlatma → HIGH olmalı),
  x-019 (çamaşır makinesi + sigorta → electric olmalı; bilinen kategori zayıflığı). Bunlar kapatılmadı.
- KURUCU: bir elektrikçi ve bir tesisatçı ustaya 30 satırı onaylatmak (her satır 1 dakika).

## A-12 — Bilgi tabanı, RAG, bağlam mühendisliği

- Ölçüm: sistem istemi 3.813 karakter (önbelleklenebilir, `prompt_cache_key`), bilgi tabanı bloğu ~1.4k karakter
  (en fazla 3 kayıt), geçmiş son 4 kullanıcı mesajı tercih için (`route.ts:1250`). Toplam bağlam küçük; maliyet
  sorunu yok.
- Geri getirme: regex + belirti puanı, hit@3 %86,7 (1.421 satır). 42 kayıtta vektör arama ölçülebilir kazanç
  vermez; kaçanlar çoğunlukla yazım hatalı varyantlar (el-flicker, pl-pressure).
- ÖNERİ (sıralı): (1) yazım toleransı: `editDistanceAtMostOne` bilgi tabanı desenlerine de uygulanmalı (bugün
  yalnızca kategori tespitinde); (2) 200+ kayıtta Supabase hibrit arama (tsvector + pgvector, RRF) — Edge Functions
  `gte-small` ile gömme ücretsiz; (3) bağlam: modele yalnızca eşleşen kaydın `safeChecks/proOnly/questions`
  alanları gidiyor, `sources` gitmiyor — doğru; (4) canlı modelde "bilgi tabanına sadakat" ölçümü için 20
  satırlık RAG değerlendirmesi (yanıt içindeki adımların KB'den gelip gelmediği) kredi gelince.

## Üretime hazırlık kararı (bu PR ile)

| Kapı | Sonuç |
|---|---|
| typecheck, lint, build | PASS |
| unit / security / mock / integration | PASS (sayılar PR açıklamasında) |
| migration zinciri + trust-db-checks | PASS (82 kontrol) |
| ai:eval kural seti | PASS (kapılar) |
| uzman seti acil kaçırma | PASS 0/11 · 3 kapı dışı FAIL raporlandı |
| e2e / ui-quality | CI (PR) |
| canlı model davranışı, fotoğraf analizi, push bildirimi | BLOCKED (kredi/anahtar) |
| gerçek cihaz (iPhone/Android) | NOT TESTED |
