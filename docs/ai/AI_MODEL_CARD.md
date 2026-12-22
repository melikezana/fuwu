# Model Kartı — Fuwi

| | |
|---|---|
| Sistem | Fuwi: kural katmanı + bilgi tabanı + temel model (OpenAI Responses API, yapılandırılmış JSON; Anthropic yedek sağlayıcı) |
| Fine-tuning | **Yok.** Modelin kendisi eğitilmemiştir; davranış istem, bilgi tabanı ve sunucu kurallarıyla belirlenir |
| İstem sürümü | `FUWI_PROMPT_VERSION` = 2026.12.22-bilgi-tabani-v1 |
| Girdi | metin (≤ 2.000 karakter, maskelenmiş: telefon/e-posta/IBAN/TCKN), isteğe bağlı fotoğraf (JPEG/PNG/WebP, boyut ve sihirli bayt kontrolü), ilçe, son mesajlar |
| Çıktı | `AssistantAnalysis` JSON (strict schema) + sunucu ekleri riskLevel/emergencyWarning/knowledgeRefs |
| Amaçlanan kullanım | Ev hizmeti ilk değerlendirme, güvenli ilk adımlar, hizmet/usta yönlendirme, ek iş fiyat/kapsam denetimi, usta iş özeti |
| Amaç dışı | Tıbbi/hukuki/finansal tavsiye, araç, yazılım; kesin teşhis; fiyat/garanti sözü; tehlikeli onarım talimatı |
| Performans (kural katmanı, sentetik set) | kategori %98,3 · kritik yakalama %97,6 · yanlış kritik alarm %0 · kapsam dışı %100 · enjeksiyon %98,2 · bilgi tabanı hit@3 %89,5 (bkz. AI_EVALUATION_REPORT) |
| Performans (model) | **ölçülmedi** (anahtar gerektirir; `FUWI_EVAL_LIVE=1`); canlı doğrulama 2026-12-21: "mutfakta musluğun altından su damlıyor" → doğru kategori, güvenli adımlar, hizmet önerisi |
| Güvenlik | enjeksiyon kalıpları (TR/EN), veri bloğu etiketleme, çıktı temizleme, acil ezme, kişisel veri maskeleme, saatlik bütçe, devre kesici |
| Bilinen zayıflıklar | tek harf hatalı anahtar sözcükler (ör. "ynık kokusu") kural katmanında kaçabilir — model katmanı bunu telafi eder ama ölçülmedi; fotoğraf–metin uyuşmazlığı ölçülmedi; EN/AR/RU'da bilgi tabanı metni Türkçe |
| Adalet | Usta eşleştirme yeni ustayı yalnızca geçmişi yok diye cezalandırmaz (assistant-match: takvim yakınlığı + mesafe + puan; puansız ustaya nötr) — ağırlıklar ayarlar dosyasında |
| İzleme | ai_usage (jeton/maliyet), ai_feedback (👍/👎, sürüm), health (devre kesici), admin › Yapay Zekâ |
