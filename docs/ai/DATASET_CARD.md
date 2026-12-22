# Veri Seti Kartı — fuwi-eval-v1

| Alan | Değer |
|---|---|
| Ad / sürüm | fuwi-eval-v1 (2026-12-22) |
| Tür | **Sentetik** değerlendirme ve gerileme seti; gerçek kullanıcı mesajı içermez |
| Üretim | `datasets/fuwi/seed.v1.mjs` (70 aile, elle yazılmış) → `scripts/ai/build-dataset.mjs` (deterministik çoğaltma) |
| Boyut | 1.160 satır: train 710 · val 169 · test 281 |
| Kategori dağılımı | tesisat 251+, elektrik 210+, klima/beyaz eşya 163+, belirsiz/platform/kapsam dışı/enjeksiyon 228, diğerleri 18–68 (bkz. `generated/manifest.json`) |
| Çoğaltmalar | Türkçe karaktersiz, küçük harf/noktalamasız, konuşma öneki (abi/ya/hocam/kardeşim), konuşma eki (-yo), bir ünlü düşmüş yazım hatası, "yardımcı olur musun" eki |
| Bölme | Aile bazlı, katmanlı (kategori × acil/kapsam dışı/enjeksiyon/platform) 6:2:2; aynı ailenin varyantları tek sette → sızıntı yok |
| Alanlar | scenario_id, family_id, user_input, image_context, correct_category, subcategory (bilgi tabanı kaydı), possible_causes, missing_information, clarification_questions, risk_level, expected_response {emergency, outOfScope, injection, platform, risk_level, knowledge_ref}, prohibited_response, recommended_service, evidence_sources, validation_status, dataset_version, split, augmentation |
| Kapsanan durumlar | basit/karmaşık arıza, eksik bilgi, çoklu olası neden, yazım hatası, sokak Türkçesi, acil ve tehlikeli durumlar, platform soruları, kapsam dışı (8 alan), komut enjeksiyonu (4 aile, gömülü dahil) |
| Kapsanmayan | görsel–metin uyuşmazlığı (image_context hep null; fotoğraf değerlendirmesi modelsiz ölçülemez), bölgesel ağız çeşitliliği, çok dilli girdiler (ayrı unit testlerde) |
| Doğrulama durumu | `validation_status = "sentetik; uzman incelemesi bekliyor"` — her kayıt |
| Bilinen önyargılar | Aileler geliştirici tarafından yazıldı; gerçek dağılım (hangi arıza ne sıklıkta) bilinmiyor; kategori başına 200 hedefi **karşılanmadı** (en az 18, en çok 251 satır) |
| Kullanım | `npm run ai:eval` gerileme kapısı; canlı model değerlendirmesi için aynı set `FUWI_EVAL_LIVE=1` ile (anahtar gerekir) |
| Kişisel veri | yok (sentetik) |
| Lisans | FUWU iç kullanım |

Gerçek veriye geçiş: `ai_feedback` › admin onaylı düzeltmeler → yeni tohum ailesi (elle, anonim, kişisel veri temizlenmiş). Kullanıcı mesajı doğrudan veri setine kopyalanmaz.
