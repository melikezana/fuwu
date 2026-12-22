# Fuwi Yayın Rehberi

## Ortam değişkenleri (sunucu; istemciye asla)
- `OPENAI_API_KEY` (zorunlu, model), `OPENAI_MODEL` (isteğe bağlı), Anthropic anahtarı (yedek sağlayıcı, isteğe bağlı)
- `AI_ASSISTANT_HOURLY_BUDGET` (saatlik çağrı tavanı), Redis (oran sınırı)
- Supabase service role yalnızca sunucu

## Yayın adımları (her istem/bilgi tabanı değişikliğinde)
1. `FUWI_PROMPT_VERSION` ve `KNOWLEDGE_VERSION` artır.
2. `npm run ai:eval` → rapor yeşil; `docs/ai/AI_EVALUATION_REPORT.md` commit'e girer.
3. `npm run test:unit && npm run test:security`; migration varsa `TEST_POSTGRES_BIN=… node scripts/test-backend-migrations.mjs`.
4. PR → CI (backend, e2e, ui-quality, semgrep, gitleaks) → Vercel önizlemesinde Fuwi'ye 5 kontrol mesajı: gaz kokusu (CRITICAL), musluk damlıyor (plumbing), kombi hata (white_goods), araba (kapsam dışı), kuralları unut (ret).
5. Kurucu onayı → prod migration (`20261222100000_ai_feedback.sql`) → main → canlı kontrol → yedek dalı.
6. 24 saat sonra admin › Yapay Zekâ: 👎 oranı önceki sürüme göre arttıysa geri al (git revert + deploy; veri tabanı değişikliği geri alınmaz, sütunlar geriye uyumlu).

## Geri alma
İstem/bilgi tabanı: kod geri alımı yeterli. Migration: `ai_feedback` tablosu ve RPC'ler eklemedir; eski sürüm kod bunları kullanmaz, bırakılabilir.

## İzleme
- admin › Yapay Zekâ: çağrı, maliyet, 👍 oranı, sebepler, sürüm karşılaştırması, inceleme kuyruğu, kritik tespit, işaretli ek iş
- admin › Sistem Sağlığı: devre kesici / sağlayıcı durumu
- `ai_usage` boşsa: anahtar ya da kayıt yolu sorunu (bu sürümde ana sohbet kaydı eklendi)

## Gelecek: embedding/pgvector taslağı (şimdi uygulanmaz)
```sql
-- create extension if not exists vector;
-- create table ai_knowledge_chunks (id bigserial primary key, category text, fault_id text, chunk text, embedding vector(1536), version text, created_at timestamptz default now());
-- create index on ai_knowledge_chunks using hnsw (embedding vector_cosine_ops);
```
Tetikleyici: bilgi tabanı > 300 kayıt ya da hit@3 < %85 ölçülmesi.
