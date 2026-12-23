# FUWU — Üretime Hazırlık (23 Aralık 2026)

**Karar:** Pilot (Kozyatağı, kapıda ödeme) için **hazır**; aşağıdaki koşullar ve bilinen kısıtlarla.
"Tam üretim" (kartlı emanet ödeme, canlı arama, model katmanı) için **hazır değil** — engeller kurucu/hukuk/sağlayıcı tarafında.

| Alan | Puan | Canlıya uygunluk |
|---|---|---|
| Güvenlik (RLS/BOLA/CSRF/başlıklar) | 88 | Uygun |
| Kimlik ve güven (passkey, belge, kapı kodu) | 84 | Uygun; gerçek cihaz tatbikatı önerilir |
| Konum | 80 | Uygun; arka plan izleme web kısıtlı |
| Mesajlaşma | 70 | Uygun (pilot); P2 iyileştirmeler |
| Arama/SMS | 40 | Yalnızca yapılandırılınca ve test araması yapılınca |
| Fuwi kural katmanı | 85 | Uygun |
| Fuwi model katmanı | — | Kredi/anahtar gelince |
| Ödeme | 60 | Kapıda ödeme uygun; kartlı emanet şirketleşme sonrası |
| Admin/operasyon | 78 | Uygun |
| Gözlemlenebilirlik | 70 | Uygun; yük testi yok |
| Mobil/UX | 78 | Uygun; gerçek cihaz Not Verified |

Yayın koşulları (sırayla): PR #81, #82, #83 CI yeşil → 5 prod migration (ai_usage, provider_quality_snapshot,
trust_reauth_intents, order_presence, redact_contact) → main birleştirme → canlı doğrulama → yedek dalları.
Kritik güvenlik testleri başarısızken yayın yapılmaz (CI kapısı + CLAUDE.md kural 8).
