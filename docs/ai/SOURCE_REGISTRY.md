# Fuwi kaynak kütüğü — özet (makine okunur hali: `src/lib/ai/knowledge/sources.ts`)

Kural: Türkiye kararında yalnızca TR resmî kaynak tek başına dayanaktır; yabancı kaynak tamamlayıcıdır ve mutlaka bir TR kaynağıyla birlikte kullanılır (testle korunur: `tests/unit/knowledge-sources.test.ts`). Mühendislik eğitimi kaynakları alan bilgisi değildir.

| id | Kaynak | Ülke | Tür | Durum | Erişim |
|---|---|---|---|---|---|
| tr-myk | MYK — Ulusal Meslek Standartları | TR | alan | verified | 2026-12-28 |
| tr-myk-sihhi-tesisatci-3 | Sıhhi Tesisatçı (Seviye 3) 13UMS0308-3 Rev 01 (RG 16.4.2023) | TR | alan | verified | 2026-12-28 |
| tr-elektrik-ic-tesisleri | Elektrik İç Tesisleri Yönetmeliği | TR | güvenlik | verified | 2026-12-22 |
| tr-acil-numaralar | 112 / 187 / 110 / 155 | TR | güvenlik | verified | 2026-12-22 |
| tr-kvkk | KVKK | TR | gizlilik | pending | — |
| tr-kvkk-yapay-zeka | KVKK Yayınları No: 76 — Yapay Zekâ Alanında Kişisel Verilerin Korunmasına Dair Tavsiyeler (Nisan 2025, 21 s.) → `KVKK_YAPAY_ZEKA_UYUM.md` | TR | gizlilik | verified | 2026-12-29 |
| us-epa-mold | EPA — Mold, Moisture and Your Home (güncelleme 2026-02-18) | US | alan (tamamlayıcı) | verified | 2026-12-28 |
| uk-hse-gas-faq | UK HSE — Domestic gas safety FAQs (2023-03-16) | UK | güvenlik (tamamlayıcı) | verified | 2026-12-28 |
| gl-owasp-llm01 | OWASP LLM01:2025 Prompt Injection | GLOBAL | mühendislik | verified | 2026-12-28 |
| us-harvard-llm-prompting, us-harvard-cs50-ai, eu-mit-sloan-prompts, cn-renmin-ai-curriculum, cn-datawhale-llm-cookbook, gl-dair-prompting-guide | Prompt / LLM eğitimi | — | mühendislik | pending | — |
| cn-qwen3-embedding, gl-supabase-semantic-search, gl-ragas | RAG altyapısı (ADR-001 eşiği aşılırsa) | — | mühendislik | pending | — |
| eu-esco | ESCO meslek taksonomisi | EU | karşılaştırma | pending | — |
| cn-samr-home-services-basic, cn-samr-hourly-cleaning | SAMR/SAC ev hizmeti standartları | CN | karşılaştırma | pending (sayfa yalnızca iskelet döndürdü) | — |
| fuwu-saha-derlemesi | FUWU usta saha notları (8 meslek) | TR | alan | pending (uzman onayı bekler) | 2026-12-22 |

Bilgi tabanında kaynak bağı olan kayıtlar: gas-smell, combi, co-suspect, radiator-heating, waterproofing, door-repair, window-repair, deep-clean, mold. Diğer kayıtlar kategori düzeyinde `sources` taşır; kayıt düzeyine bağlanması sıradaki iş.

Kaynak nasıl "verified" olur: belge açılır, ilgili bölüm özetlenir (kopyalanmaz), `retrieved` tarihi yazılır; güvenlik-kritikse ek olarak uzman onayı (`AI_EXPERT_EVAL_REPORT.md` akışı).
