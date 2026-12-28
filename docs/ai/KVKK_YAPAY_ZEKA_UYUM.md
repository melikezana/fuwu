# KVKK "Yapay Zekâ Alanında Kişisel Verilerin Korunmasına Dair Tavsiyeler" — Fuwi eşlemesi

Kaynak: KVKK Yayınları No: 76, Nisan 2025, 21 sayfa (kütük: `tr-kvkk-yapay-zeka`, verified 2026-12-29). Belge telifli; burada alıntı yok, yalnızca kendi cümlelerimizle özet ve FUWU'daki karşılığı. Hukuki görüş değildir; yayın öncesi KVKK danışmanı incelemesi `docs/audit/REMAINING_BLOCKERS.md`'de.

Belge, 6698 sayılı Kanun çerçevesinde geliştirici/üretici/servis sağlayıcı ve karar alıcılar için öneriler verir; Avrupa Konseyi ve OECD metinlerinden yararlanır. FUWU hem geliştirici hem servis sağlayıcıdır; Fuwi'nin model sağlayıcıları (OpenAI/Anthropic) veri işleyen konumundadır.

| Tavsiye (özet) | FUWU'da karşılığı | Durum | Kanıt |
|---|---|---|---|
| Tasarımdan itibaren veri koruma; projeye özel uyum programı | Fuwi için bu belge + CLAUDE.md "konum gereksiz kaydedilmez" kuralı; service role istemciye inmez | Var | `CLAUDE.md`, `src/lib/ai/guardrails.ts` |
| Aynı sonuca kişisel veri işlemeden ulaşılabiliyorsa anonim/asgari veri | Modele mesaj maskelenerek gider (telefon, e-posta, TCKN, IBAN, adres); fotoğrafın yalnızca özeti (hash) saklanır; EXIF sıyrılır | Var | `redactForModel`, `route.ts:529`, `ImageUploader.tsx` |
| Amaç belirli ve sınırlı | Model yalnızca ev hizmeti analizi yapar; kapsam dışı istekler reddedilir; eşleştirme ve sipariş sunucuda | Var | `assistant-prompt.ts`, `out-of-scope.ts` |
| Aydınlatma ve gerekli hâllerde onay | Fuwi yapay zekâ olduğunu söyler; giriş ekranında KVKK aydınlatma metni; fotoğraf ve konum için cihaz izni + amaç metni | Kısmen: fotoğrafın dış model sağlayıcıya gönderildiği açıkça yazılmalı | `giris`, `app.json` izin metinleri → **iş: Fuwi fotoğraf eklerken tek satır bilgi** |
| Özel nitelikli veri varsa daha sıkı tedbir | Fuwi sağlık/din/etnik veri istemez; kullanıcı yazarsa modele maskelenmeden gidebilir | Eksik: özel nitelikli veri desenleri maskeleyiciye eklenmeli | **iş: redactForModel'e sağlık/din ifadeleri için "özel veri" filtresi + uyarı** |
| Yüksek riskte mahremiyet etki değerlendirmesi | Canlı konum + yüz doğrulama (cihaz passkey, biyometrik veri FUWU'ya gelmez) için risk notu var; resmî etki değerlendirmesi yok | Eksik | **iş: hukuk incelemesiyle birlikte kısa DPIA** |
| Ayrımcılık ve ön yargı önleme; model doğruluğu sürekli izlenir | Eşleştirme deterministik (yetki, müsaitlik, bölge, puan); tercih ağırlığı şeffaf; eval setleri ve `ai_feedback` | Var | `assistant-match.ts`, `docs/ai/AI_MASTER_EVAL_REPORT.md` |
| Yalnızca otomatik işlemeye dayalı karara maruz bırakmama; itiraz hakkı; insan müdahalesi | Fuwi karar vermez, yönlendirir; randevuyu kullanıcı kurar; usta reddi/askıya alma admin kararıdır; ek iş müşteri onayıyla | Var | `CrewAssign`, `extra-review.ts`, admin paneli |
| İşlemeyi durdurma; silme / yok etme / anonimleştirme imkânı | Hesap silme uygulama içinde (`/hesap-silme`); konum geçmişi tutulmaz; sohbet kapanınca mesajlar okunmaz | Kısmen: Fuwi sohbet geçmişini kullanıcı tek tuşla silebilmeli | **iş: "Fuwi sohbetlerimi sil"** |
| Paydaşların veri sorumlusu / veri işleyen statüsü baştan belirlenir | OpenAI/Anthropic = veri işleyen; sözleşme (DPA) ve yurt dışı aktarım açık rıza/standart sözleşme gerekir | Eksik (hukuk) | **iş: DPA ve aktarım dayanağı, aydınlatma metnine ekleme** |
| Kullanıcıya daha az müdahaleci alternatif sunulmalı | Fuwi'siz akış var: kategori listesinden usta seçme, fotoğrafsız/konumsuz kullanım | Var | Ana sayfa "Hizmetler", ilçe elle seçimi |
| Hesap verebilirlik, kayıt | `ai_usage` (sürüm, gecikme, sonuç), `ai_feedback`, prompt sürümü; metin loglanmaz | Var | `src/lib/ai/usage.ts` |
| Çalışanlara veri mahremiyeti eğitimi | Tek kişilik ekip; bu belge ve CLAUDE.md kuralları | Var |  |

## Açılan işler (öncelik) — 29 Aralık durumu
1. ✅ Fotoğraf aydınlatma satırı: fotoğraf eklenince composer altında tek satır (4 dil) — `FuwiEntry.tsx`, `i18n.ts photoNotice`.
2. ✅ Özel nitelikli veri filtresi: `redactSpecialCategories` (sağlık, inanç, köken, cinsel yönelim, siyasi/sendika/mahkûmiyet) model geçidinde ve analiz ucunda uygulanır; kullanıcıya `specialDataNote` gösterilir; metin loglanmaz. Testler: `tests/unit/special-category-redaction.test.ts`, `tests/security/ai-gateway-special-data.test.ts`.
3. ✅ "Fuwi sohbet geçmişimi sil": `DELETE /api/ai-assistant/history` (yalnızca oturumdaki kullanıcı, aynı köken, oran sınırı, denetim kaydı sayısal); Fuwi başlığında çöp kutusu düğmesi. Test: `tests/security/ai-history-delete-api.test.ts`.
4. ⏳ P2 — Hukuk: OpenAI/Anthropic DPA ve yurt dışı aktarım dayanağı; aydınlatma metni güncellemesi; kısa DPIA (canlı konum + Face ID). Mobil uygulamada aynı üç madde ayrı PR (mobil dal).

## İlgili: iş fotoğrafları (29 Aralık)
Usta işin öncesi/sonrası fotoğrafı (2+2) ve tek cümle not; müşteri önceden izin verir, bitişte görüp onaylar. Fotoğraflar Fuwi'ye ya da yapay zekâ sağlayıcısına gönderilmez. KVKK eşlemesi (açık rıza, geri alma, EXIF silme, 30 gün saklama, server-only erişim): `docs/kvkk/IS_FOTOGRAFLARI.md`.
