# FUWU — Yapay Zekâ Değerlendirmesi (23 Aralık 2026)

Ayrıntılı denetim: `docs/ai/AI_ENGINEERING_AUDIT_2026-12-23.md` (12 bulgu, dosya/satır, test, çözüm). Bu dosya özet ve puan.

| Alan | Durum | Puan | Kanıt |
|---|---|---|---|
| Görsel arıza analizi | Not Verified (BLOCKED) | — | OpenAI kredi bitik, Anthropic 401; kod yolu var, canlı ölçüm yok |
| Doğal dil / Türkçe | Production Ready (kural) | 85 | kategori %97,1 (1.421 sentetik satır); konuşma dili normalizasyonu |
| Aciliyet ve tehlike sınıflandırması | Production Ready | 90 | acil kaçırma 0/11 (uzman seti), 0 tehlikeli talimat; acil durum her daldan önce (PR #82) |
| Usta önerisi | Production Ready | 80 | saat/puan/fiyat/yakınlık/tercih/bütçe/tanıdık usta |
| RAG / bilgi tabanı | Production Ready (regex) | 75 | hit@3 %86,7; 10 kategori/42 arıza/9 küçük iş; pgvector 200+ kayıtta |
| Model geçidi ve çoklu yedek | Production Ready | 85 | OpenAI → Anthropic → kural; devre kesici; kalıcı arızada admin bildirimi (PR #82) |
| Halüsinasyon önleme | Production Ready | 80 | risk/acil deterministik; fiyat uydurma yok (katalog); şema + iş kuralı doğrulaması; katı boolean (PR #82) |
| İstem enjeksiyonu | Production Ready | 85 | %98,2; doğrudan girişimde model çağrılmaz |
| İnsan döngüsü | Production Ready | 85 | 👍/👎 + admin kuyruğu; güven sinyallerinde otomatik yaptırım yok |
| Değerlendirme | Partially Implemented | 70 | kural seti CI kapısı; uzman seti 30 satır (onay bekliyor); canlı model seti BLOCKED |
| Maliyet | Production Ready | 80 | önbellekli sistem istemi 3,8k karakter; saatlik bütçe; maliyet özeti yalnızca başarılı çağrılar |
| Gecikme / hata oranı | Production Ready (PR #82) | 75 | p50/p95, hata, yedek moda düşüş; canlı değer yok |

Veri sızıntısı: aile bazlı 6:2:2 bölme (`scripts/ai/build-dataset.mjs`), aynı aile iki bölmede yer almaz — PASS.
FUWU'ya ait olmayan veri eğitimde kullanılmadı; fine-tuning yok — PASS.

Genel puan: 80 (model katmanı ölçülemediği için üst sınır; kredi gelince canlı değerlendirme ile güncellenir).
