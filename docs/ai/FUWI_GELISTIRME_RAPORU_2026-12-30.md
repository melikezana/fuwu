# Fuwi — "ADVANCED HOME SERVICES DEVELOPMENT" komutu uygulama raporu (30 Aralık 2026)

Kurucunun 30 Aralık'ta verdiği 14 maddelik komut, 28 Aralık'ta tamamlanan MASTER komutuyla (PR #89, #90, #91) büyük ölçüde örtüşüyor. Kural "önceki geliştirmeleri koru, aynı özellikleri tekrar yazma" olduğu için önce madde madde mevcut durum çıkarıldı, yalnızca gerçekten eksik olan yapıldı. Aşağıda her maddenin durumu, dosya yollarıyla.

## Madde madde durum

| # | Komut maddesi | Durum | Kanıt / dosya |
|---|---|---|---|
| 1 | Mevcut sistemi incele | BULUNDU — yeniden yazılmadı | `src/lib/ai/*` (analyze route, model-gateway, guardrails, knowledge/*), `docs/ai/AI_ARCHITECTURE.md`, `docs/ai/FUWI_MASTER_RAPORU_2026-12-28.md` |
| 2 | 13 küresel kaynak (MYK, KVKK, EPA, MIT Sloan, CS50, ESCO, HSE, SAMR, Qwen3-Embedding, llm-cookbook, Supabase semantic search, ragas, OWASP LLM01) | BULUNDU — 13/13 kütükte, erişim tarihi ve lisans notuyla | `src/lib/ai/knowledge/sources.ts` (22 kayıt), `docs/ai/SOURCE_REGISTRY.md` |
| 3 | 13 kategori için yapılandırılmış bilgi | BULUNDU 48 kayıt; **EKLENDİ**: kayıt düzeyinde inceleme durumu/tarihi/kim (`review`), kaynak zinciri (`faultProvenance`), acil kayıtlara güvenli yönlendirme (`safeRouting`), taslak kaydın production'da geri getirilmemesi (`isPublishable`) | `src/lib/ai/knowledge/types.ts`, `index.ts`, `electric.ts`, `plumbing.ts`, `white-goods.ts`, `home-services.ts`; test `tests/unit/knowledge-review.test.ts` |
| 4 | Türkçe anlama — 7 örnek cümle | 3'ü sette vardı; **EKLENDİ** 6 cümle birebir yazımla. "kombi sıcak su vermiyo" kural katmanında kombi kaydını bulmuyordu → desen genişletildi (`vermiyor|akitmiyor|tutmuyor|yok`) | `scripts/ai/build-master-dataset.mjs`, `datasets/fuwi/master.v1.jsonl` (289 → 295), `white-goods.ts` |
| 5 | RAG / pgvector + Qwen3 karşılaştırması | ERTELENDİ (ADR-001 eşikleri aşılmadı; 30 Aralık durum kontrolü eklendi). Qwen3: çıkarım ortamı yok; OpenAI: kredi yok → karşılaştırma BLOCKED, gerekçesi yazıldı | `docs/adr/ADR-001-rag-pgvector.md` |
| 6 | Asistan davranışı (kısa Türkçe, soru sor, teşhis/fiyat uydurma, acilde akışı durdur) | BULUNDU — prompt sürümü `2026.12.28-master-v1`; acil yönlendirme artık kayıttaki `safeRouting` metnini kullanır (187 gaz, 112 acil) | `assistant-prompt.ts`, `knowledge/index.ts emergencyWarningFor` |
| 7 | Fotoğraf analizi | BULUNDU — isteğe bağlı, sihirli bayt + boyut doğrulama, özel depolama, EXIF; KVKK aydınlatma satırı (#91) | `analyze/route.ts`, `FuwiEntry.tsx photoNotice` |
| 8 | Gerçek usta eşleştirmesi | BULUNDU — yalnızca `is_active && is_approved`, kategori, ilçe, müsaitlik, gerçek puan; uygun usta yoksa boş liste | `src/lib/ai/provider-tools.ts`, `assistant-match.ts` |
| 9 | Mobil deneyim | BULUNDU — mobil QA ve izleme PR #87/#88 (`mobil-uygulama` dalı); iOS/Android yayın yolu `docs/STORE_SUBMISSION.md` | `docs/MOBIL_QA_2026-12-28.md` |
| 10 | Güvenlik | BULUNDU — RLS testleri, prompt injection seti (14 vaka), service role istemciye kapalı, model SQL çalıştırmaz, randevu/ödeme kullanıcı onayı olmadan oluşmaz | `tests/security/*`, `trust-db-checks.mjs`, `guardrails.ts` |
| 11 | ≥200 Türkçe değerlendirme örneği, 12 kapsam sınıfı | BULUNDU 289 → **295**; 16 sınıf (komuttaki 12'nin tamamı dahil); 54 güvenlik-kritik vaka uzman onayı bekliyor | `datasets/fuwi/master.v1.jsonl`, `tests/ai-eval/fuwi-master.eval.test.ts` |
| 12 | Ölç ve iyileştir | YAPILDI — eval yeniden koştu: **295/295**, kategori isabeti 108/108, enjeksiyon kaçırma 0, fiyat/telefon uydurma 0. Gerçek model gecikmesi ve istek başına maliyet ölçülemedi: OpenAI kredisi yok (kural katmanı ölçüldü) | `docs/ai/AI_MASTER_EVAL_REPORT.md` |
| 13 | Uygulama sırası | İzlendi (A→J); deploy yalnızca kurucu onayıyla | bu PR |
| 14 | Teslim raporu | Bu belge | — |

## Yapılan değişiklikler (bu PR)
- `src/lib/ai/knowledge/types.ts`: `KnowledgeReview`, `ReviewStatus`, `FaultEntry.review?`, `FaultEntry.safeRouting?`, `CategoryKnowledge.review` (zorunlu).
- `src/lib/ai/knowledge/index.ts`: `effectiveReview`, `faultProvenance`, `isPublishable`; `retrieveKnowledge` production'da taslakları atlar; prompt ve acil uyarı `safeRouting` kullanır.
- 10 kategoriye `review: { status: "verified", date: "2026-12-28", by: "kurucu + kaynak kütüğü" }`; 4 acil kayda (`gas-smell`, `pipe-burst`, `shock-sensation`, `co-suspect`) resmî hatlı güvenli yönlendirme.
- Kombi deseni: "sıcak su vermiyo/yok" artık `combi` kaydını bulur.
- Dataset: 6 yeni vaka (komuttaki birebir cümleler).
- `docs/adr/ADR-001-rag-pgvector.md`: 30 Aralık durum kontrolü.

## Çalıştırılan testler
| Test | Sonuç |
|---|---|
| `tests/unit/knowledge-review.test.ts` (3) | PASS |
| `npm run ai:eval` (master 295 vaka + uzman + temel setler) | PASS 7/7 dosya; 295/295 |
| `npm run typecheck`, `check:lint` | PASS |
| `test:unit`, `test:security`, `test:mock`, `check:build` | PASS (sayılar PR açıklamasında) |
| Gerçek model (OpenAI/Anthropic) ile canlı ölçüm | BLOCKED — kredi yok; mock/kural katmanı gerçek model gibi raporlanmadı |
| Qwen3-Embedding karşılaştırması | BLOCKED — çıkarım ortamı yok, külliyat yok (ADR-001) |

## Veritabanı migration
Yok. Bu PR şema değiştirmez.

## Güncellenen AI promptları
Prompt sürümü değişmedi (`2026.12.28-master-v1`); yalnızca bilgi tabanı bağlamına acil kayıtlarda "Güvenli yönlendirme: …" satırı eklendi.

## Mobil uyumluluk
Web tarafı değişiklikleri API düzeyinde; mobil uygulama aynı `/api/ai-assistant/analyze` ucunu kullanır, ekran değişikliği gerekmez.

## Kalan riskler
- 54 güvenlik-kritik eval vakası uzman onayı bekliyor (status `needs_expert_review`).
- Canlı model yokken Fuwi kural katmanıyla çalışıyor; model açılınca aynı eval yeniden koşulmalı (gecikme/maliyet o zaman ölçülür).
- RAG yok; standart metinlerden alıntı gerekirse ADR-001 eşiklerine göre açılır.
- Hukuk: OpenAI/Anthropic DPA, aydınlatma metni, DPIA (KVKK belgesi 4. madde).

## Gerekli ortam değişkenleri (yalnızca adlar)
`OPENAI_API_KEY`, `OPENAI_VISION_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`. Yeni değişken eklenmedi.

## Yayına hazırlık
HAZIR — şema değişikliği yok, davranış değişikliği yalnızca acil yönlendirme metni ve kombi deseni; tüm kapılar yeşil olunca kurucu onayıyla main'e alınır.
