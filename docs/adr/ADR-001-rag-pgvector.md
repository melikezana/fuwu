# ADR-001 — Fuwi için RAG / pgvector: şimdi değil, eşik tanımlı

Tarih: 2026-12-28 · Durum: Kabul edildi · Karar: Kurucu onayı sonrası uygulanır

## Bağlam
MASTER PROMPT Faz 4, "mevcut mimari haklı çıkarıyorsa" pgvector tabanlı RAG ister. Fuwi'nin bilgi tabanı bugün koddadır: 10 kategori, 47 arıza kaydı (`src/lib/ai/knowledge/*`), her kayıt belirti/neden/soru/güvenli kontrol/yalnızca-usta alanlarıyla yapılandırılmış ve `sourceIds` ile kaynak kütüğüne (`sources.ts`, 22 kaynak) bağlı. Geri getirme deterministiktir: Türkçe sadeleştirme (`foldText`, `normalizeSpoken`) + desen/belirti puanı (`retrieveKnowledge`). Modele yalnızca eşleşen kayıtlar `<bilgi_tabani>` bloğunda, kaynak kimlikleriyle gider.

## Seçenekler
1. **Mevcut yapıyı korumak** `[BULUNDU: src/lib/ai/knowledge/index.ts]` — 0 maliyet, 0 gecikme, testlenebilir (289 vakalık master seti %100), kaynak atfı kayıt düzeyinde. Sınır: kayıt sayısı büyüyünce desen yazmak zorlaşır; serbest metin belgeler (MYK PDF'leri) doğrudan aranamaz.
2. **pgvector + embedding (Supabase)** — belge kütüğü, parçalama, gömme, metadata filtresi, yeniden sıralama. Maliyet: embedding çağrısı (sorgu başına), yeni tablolar/RLS, model sürümü yönetimi (aynı indekste farklı modelin vektörü karşılaştırılmaz), değerlendirme (Ragas). Fayda bugün düşük: onaylı belge sayısı 1 (MYK Sıhhi Tesisatçı); diğer resmî kaynaklar "pending".
3. **Hibrit** — deterministik kayıtlar birincil; pgvector yalnızca onaylı PDF/standart metinleri için ikinci kademe.

## Karar
Seçenek 1 şimdi; Seçenek 3'e geçiş **eşikleri**:
- Onaylı (review=verified, TR) belge sayısı ≥ 5 **ve** toplam metin > 200 sayfa, ya da
- master/expert setinde "missing_knowledge" sınıfında kural katmanının dayanak bulamadığı vaka oranı > %20, ya da
- kurucu Fuwi'nin standart metinlerinden alıntıyla cevap vermesini isterse.

Geçişte: `fuwi_documents` (kütük, sürüm, lisans, review), `fuwi_chunks` (pgvector, embedding_model, dims), RLS server-only, `match_fuwi_chunks` SECURITY DEFINER → definer matrisi; Qwen3-Embedding ve OpenAI text-embedding Türkçe 50 sorguda karşılaştırılır (recall@3, gecikme, maliyet); farklı modeller ayrı indekste.

## Sonuçlar
- RAG "model ağırlığını değiştirmez"; Fuwi için ince ayar gündemde değil (Faz 12: prompt + bilgi tabanı + yapılandırılmış çıktı + eval yeterli; ince ayar yalnızca eval kalıcı sorun gösterirse ve kurucu onayıyla).
- Kaynak atfı bugün `sourceIds` ile sağlanır; kullanıcıya kaynak adı gösterilmez, admin ve eval raporlarında izlenir.

## Durum kontrolü — 30 Aralık 2026
Eşikler yeniden ölçüldü: onaylı (review=verified) **belge** sayısı 0 (bilgi tabanı yapılandırılmış kayıtlardan oluşur, PDF/metin külliyatı yok); master setinde `missing_knowledge` sınıfında kural katmanı 12/12 vakayı doğru "bilgi yok" diye işaretliyor (<%20 dayanaksız). Eşik aşılmadı → pgvector/RAG **yine ertelendi**. Qwen3-Embedding ile OpenAI text-embedding karşılaştırması da bu nedenle ve şu kısıtlarla yapılmadı: Vercel'de Qwen3 için çıkarım çalışma zamanı yok (ayrı GPU/CPU servisi gerekir), OpenAI tarafında kredi yok; karşılaştırma ancak bir TR belge külliyatı ve 50 sorguluk etiketli set hazır olduğunda anlamlı. Embedding modelleri karışmasın diye `fuwi_chunks.embedding_model` sütunu tasarımda zorunlu tutuldu (uygulanınca). Bugünkü ek: her kayıt için inceleme durumu/tarihi ve kaynak zinciri (`faultProvenance`), taslak kayıtların production'da geri getirilmemesi (`isPublishable`).
