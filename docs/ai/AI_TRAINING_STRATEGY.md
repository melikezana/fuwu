# Fuwi — Eğitim Stratejisi

## Dürüst çerçeve

FUWU'da **model fine-tuning yapılmamıştır ve bu aşamada yapılmamalıdır.** Gerekçe: (1) gerçek, etiketli, izinli kullanıcı verisi yok (pilot henüz başlıyor); (2) sentetik veriyle fine-tuning kalibrasyonu bozar ve maliyetlidir; (3) güçlü temel model + yapılandırılmış bilgi tabanı + istem + ölçüm döngüsü aynı hedefe ölçülebilir ve geri alınabilir biçimde ulaşır. "Eğitim" sözcüğü burada **bilgi mühendisliği ve değerlendirme döngüsü** anlamındadır.

## Seçenekler ve karar

| Yaklaşım | Maliyet | Veri ihtiyacı | Geri alınabilirlik | Karar |
|---|---|---|---|---|
| İstem mühendisliği | düşük | yok | anında (sürüm sabiti) | ✅ kullanılıyor |
| Yapılandırılmış bilgi tabanı + geri getirme | düşük (geliştirme) | uzman içerik | anında | ✅ kullanılıyor (42 kayıt) |
| RAG (embedding/pgvector) | orta (embedding çağrısı, tablo) | yüzlerce belge | kolay | ⏳ kayıt sayısı > 300 olunca |
| Araç çağrısı (tool calling) | düşük | yok | kolay | ✅ kısmen (usta eşleştirme sunucuda) |
| Fine-tuning | yüksek | ≥ 1.000 doğrulanmış gerçek örnek | zor | ❌ şimdi değil; ölçüt aşağıda |

Fine-tuning tetikleyicisi: ≥ 1.000 uzman onaylı gerçek diyalog, ölçülmüş bir açık (ör. kategori doğruluğu < %90 canlıda) ve istem/bilgi tabanıyla kapanmadığının kanıtı. Üçü birden olmadan başlatılmaz; başlatılırsa kurucu onayı ve ayrı bütçe gerekir.

## Aşamalar ve başarı ölçütleri

| Aşama | Ne yapıldı | Ölçüt |
|---|---|---|
| Alan bilgisi edinimi | 10 kategori, 42 arıza kaydı, 51 kavram, 29 kaynak (resmî, üretici, meslek standardı, uzman derlemesi) | her kaydın 9 zorunlu alanı dolu (unit test) |
| Veri seti mühendisliği | 70 aile → 1.160 sentetik satır, 7 çoğaltma türü, aile bazlı 6:2:2 bölme | sızıntı yok (aile tek sette), her grup test setinde |
| Veri doğrulama | şema + içerik testleri; fiyat rakamı yok; tehlikeli talimat yok | unit testler yeşil |
| Müfredat tasarımı | temel → ara → ileri → vaka → güvenlik → gerçek senaryo (bilgi tabanı alan sırası) | kayıt yapısı |
| İstem optimizasyonu | sabit sistem talimatı (önbellek) + mesaja özel bilgi | sabit metin 24k → 16k karakter |
| Geri getirme optimizasyonu | desen+belirti puanı, konuşma dili normalizasyonu, kategori ipucu | hit@3 %89,5 (test %94,1) |
| Model değerlendirmesi | kural katmanı ölçüldü (bkz. AI_EVALUATION_REPORT) | kategori %98,3, kritik yakalama %97,6, yanlış alarm %0 |
| İnsan uzman incelemesi | **BLOCKED**: bilgi tabanı ve veri seti uzman imzası bekliyor | her kayıtta `validation` alanı |
| Hata analizi | başarısız örnekler raporda; kalan kaçaklar tek harf hatalı anahtar sözcükler | rapor "Başarısız örnekler" |
| Kontrollü iyileştirme | istem sürümü sabiti; ai_feedback sürüm karşılaştırması | admin › Yapay Zekâ |
| Üretim izleme | ai_usage, ai_feedback, health, kritik tespit sayısı, işaretli ek iş | admin paneli |

## Geri bildirim döngüsü

Etkileşim → kullanıcı 👍/👎 (+sebep) → `ai_feedback` (metinsiz) → admin düzeltme (doğru kategori) → `review_status=accepted` → yeni tohum ailesi olarak `datasets/fuwi/seed.v*.mjs`'e **elle** eklenir (uzman onayı) → `npm run ai:eval` → istem/bilgi tabanı değişikliği → sürüm artar → önce önizleme (Vercel preview) → canlı.

Kurallar: kullanıcı mesajı otomatik eğitim verisi olmaz; kişisel veri veri setine girmez; model canlıda kendi davranışını değiştiremez; performans düşerse istem sürümü geri alınır (git revert + deploy).
