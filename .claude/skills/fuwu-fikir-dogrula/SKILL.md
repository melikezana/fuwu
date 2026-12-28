---
name: fuwu-fikir-dogrula
description: Yeni özellik, segment ya da bölge fikrini FUWU verisi ve pazar kanıtıyla sınar; RICE puanı ve P0–P3 bandı verir. "Bu fikir iyi mi?" yerine kullan.
---
Girdi: tek cümlelik fikir (örn. "Çırağa da kimlik belgesi şartı", "Ataşehir'e genişleme", "halı yıkama aboneliği").

1. **Talep kanıtı**: `docs/research/*` ve `FUWU_MARKET_RESEARCH.md`'deki gerçek şikâyet/arama örneklerini tara; varsa `[BULUNDU: dosya]` ile alıntıla (15 kelimeden kısa). Yoksa `fuwu-market-research` ile 5–10 yeni örnek topla; kaynak bağlantısı olmayan örnek yazılmaz.
2. **Hedef kullanıcı**: müşteri / usta / çırak; pilot bölge (Kozyatağı) içinde mi? Dışıysa bunu `[ONAY-GEREKLİ]` olarak işaretle — bölge kararı kurucunundur.
3. **Rakipler**: Armut, Urban Company, Taskrabbit, Thumbtack, Martı TAG'da benzeri var mı? Bağlantı ver; yoksa "görülmedi `[ÇIKARIM]`".
4. **Para**: komisyon ve hizmet bedeli pilotta 0; canlı tahsilat yok (şirket kurulana kadar). Fikir gelir varsayıyorsa `[HİPOTEZ]`.
5. **Riskler**: KVKK (konum, belge, yüz), güven (sahte usta/yorum yasak), teknik (RLS, definer matrisi), operasyon (usta arzı).
6. **RICE**: Reach (pilotta aylık etkilenen kişi, kaynaklı), Impact (0.25–3), Confidence (% — kanıt etiketlerine göre), Effort (kişi-gün). Puan = R×I×C/E. Band: P0 güven/para/yasal; P1 pilot KPI; P2 büyüme; P3 sonra.
7. Çıktı: 1 paragraf karar önerisi + RICE tablosu + "ilk 2 haftada ne ölçeriz". `docs/research/FIKIR_<slug>_<tarih>.md` olarak kaydet; kuruca üç cümlelik özet.
Yapma: pazar büyüklüğü uydurma; "herkes ister" cümlesi; kaynaksız rakam.
