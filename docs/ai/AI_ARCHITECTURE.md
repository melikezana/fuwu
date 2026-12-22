# Fuwi — Yapay Zekâ Mimarisi

Sürüm: 2026-12-22 · İstem sürümü `2026.12.22-bilgi-tabani-v1` · Bilgi tabanı 10 kategori / 42 arıza kaydı / 29 kaynak

## Amaç

Fuwi, FUWU'nun ev hizmetleri asistanıdır: müşterinin derdini anlar, güvenli ilk adımları söyler, doğru hizmete ve ustaya yönlendirir, kapıda çıkan ek işi denetler. Satış baskısı yapmaz; müşteriyi gereksiz hizmetten korur. Hiçbir zaman kesin teşhis koymaz, yerinde incelemenin yerini aldığını söylemez.

## Katmanlar (istek akışı)

```
İstemci (FuwiEntry / sipariş ekranı)
  → /api/ai-assistant/analyze (aynı köken, 64 KB gövde, IP oran sınırı, saatlik küresel bütçe)
    1. Doğrudan enjeksiyon → sabit ret (model çağrılmaz)               src/lib/ai/guardrails.ts
    2. Yönlendirme niyeti (usta olmak, siparişlerim) → akış             src/lib/ai/intents.ts
    3. Platform sorusu (ödeme, iptal, kapı kodu) → bilgi tabanı cevabı  src/lib/ai/fuwu-knowledge.ts
    4. Kapsam dışı (araba, sağlık, ödev…) → kibar ret                   src/lib/ai/out-of-scope.ts
    5. Acil işaret → urgency=emergency, risk=CRITICAL, usta araması yok  fallback-analysis + knowledge
    6. Arıza analizi:
       a. kategori tespiti (anahtar sözcük + yazım toleransı)           src/lib/ai/fallback-analysis.ts
       b. bilgi tabanı geri getirme (top-3)                              src/lib/ai/knowledge/index.ts
       c. model çağrısı (OpenAI Responses; Anthropic yedek)              model-gateway.ts, analyze/route.ts
          - sistem talimatı SABİT (önbelleklenir): kurallar + FUWU bilgisi + kısa uzman özetleri
          - kullanıcı turu: <bilgi_tabani> (ilgili 3 kayıt) + <kullanici_verisi> (maskelenmiş mesaj, fotoğraf)
          - yapılandırılmış çıktı: assistantAnalysisJsonSchema (strict)
       d. model yoksa/zaman aşımı → kural tabanlı analiz (degraded=true)
       e. güvenlik üst katmanı: acil ezme, riskLevel, emergencyWarning, knowledgeRefs (deterministik)
    7. Usta eşleştirme (ilçe, takvim, puan, mesafe) ve hizmet önerisi   assistant-match.ts, service-recommendations.ts
  → Kalıcılık: ai_conversations/ai_messages/ai_analyses (metin kullanıcıya ait, RLS), ai_usage (jeton), ai_feedback (metinsiz)
```

Ek iş denetimi (`/api/commerce/orders/[id]` action=extra) aynı ilkeyle çalışır: kurallar (kapsam dışı red, tutar oranı) → model (fotoğraflı fiyat bandı) → karar müşterinin. Bkz. `src/lib/ai/extra-review.ts`.

## Neden böyle

| Karar | Gerekçe |
|---|---|
| RAG yerine deterministik geri getirme | 10 kategori × ~4 kayıt; desen+belirti puanlaması %89,5 hit@3 veriyor, ücretsiz, test edilebilir, çevrimdışı çalışır. pgvector/embedding kayıt sayısı birkaç yüzü geçince eklenir (migration taslağı: `docs/ai/AI_DEPLOYMENT_GUIDE.md`). |
| Bilgi tabanı kullanıcı turunda | Sistem talimatı sabit kalınca OpenAI istem önbelleği çalışır (girdi jetonunun ~%50'si indirimli). Sabit metin 24 bin → 16 bin karaktere indi; mesaja özel bilgi ~2,5 bin karakter. |
| Risk seviyesi modelden istenmez | Model "güven skoru" kalibre değildir. CRITICAL kararı kurallar + bilgi tabanı tetikleyicileriyle verilir; model yalnızca metni yazar. |
| Fine-tuning yok | Yeterli gerçek veri yok (bkz. AI_TRAINING_STRATEGY). İstem + bilgi tabanı + değerlendirme döngüsü ölçülebilir ve geri alınabilir. |
| Mesaj metni geri bildirimde saklanmaz | KVKK ve veri minimizasyonu: admin yalnızca kategori/risk/kayıt kimliği görür; metin zaten kullanıcının kendi ai_messages kaydında. |

## Dosya haritası

- `src/lib/ai/knowledge/` — bilgi tabanı (types, electric, plumbing, white-goods, home-services, index)
- `src/lib/ai/eval/pipeline.ts` — modelsiz karar katmanı (rota ile aynı sıra; değerlendirme bunu çağırır)
- `src/lib/ai/prompt-version.ts` — istem/bilgi tabanı sürümü (ai_usage, ai_feedback'e yazılır)
- `datasets/fuwi/seed.v1.mjs` → `scripts/ai/build-dataset.mjs` → `datasets/fuwi/generated/*.jsonl`
- `tests/ai-eval/fuwi-rules.eval.test.ts` → `docs/ai/AI_EVALUATION_REPORT.md` (`npm run ai:eval`)
- `src/app/admin/ai/` + `src/services/admin/ai-intelligence.ts` — admin paneli
- `src/app/api/ai-assistant/feedback/route.ts` + `src/components/fuwi/FuwiFeedback.tsx` — geri bildirim

## Yapılandırılmış çıktı

`AssistantAnalysis`: summary, likelyIssue, category, urgency, confidence, safeFirstSteps, avoidDoing, professionalNeeded, emergencyMessage, followUpQuestions, providerSearchRecommended + sunucu ekleri: riskLevel (LOW|MODERATE|HIGH|CRITICAL), emergencyWarning, knowledgeRefs. Model çıktısı `parseAssistantAnalysis` ile doğrulanır; geçersizse kural tabanlı cevap. AI çıktısı hiçbir yerde SQL/HTML/kod olarak çalıştırılmaz; metinler `scrubAssistantText` ile temizlenir (bağlantı, telefon, IBAN yok).

## Sınırlar

- Fotoğraf analizi modele bağlıdır; model yokken fotoğraf değerlendirilmez (kural katmanı metne bakar).
- Bilgi tabanı İstanbul/Türkiye konutları içindir; ticari tesisat ve sanayi dışıdır.
- Çok dilli (EN/AR/RU) kural katmanı yalnızca kategori ve acil durum yakalar; metinler Türkçe şablon değildir.
