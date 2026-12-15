# FUWU — Kurucu Raporu (15 Aralık 2026)

## 1. Önceki durum (14 Aralık sabahı)
Sabit fiyatlı doğrudan satın alma, Fuwi (4 dil, ses/fotoğraf), belgeyle usta başvurusu, kapıda Face ID + kapı kodu, canlı takip, ek iş onayı, numarasız mesaj/arama, kapıda ödeme, CI kalite kapıları canlıdaydı. Eksikler: yola çıkış doğrulaması, hatırlatma, admin canlı takip, usta iptali/no-show akışı, ürün analitiği ve kurucu metrikleri, araştırma temeli, kalıcı Claude talimatları.

## 2. Tespit edilen gerçek müşteri problemleri
~215 müşteri + ~120 usta kaydı (Şikayetvar, Trustpilot, mağaza yorumları, haber). İlk 5 müşteri: usta gelmedi/son dakika iptal, destek ulaşılamıyor, kalitesiz işçilik/hasar, iade yavaş, sürpriz ek ücret. İlk 5 usta: kazanılmayan iş için teklif ücreti, sahte talep, gerekçesiz askı, haksız puan, şeffaf olmayan ücret. Ayrıntı: `FUWU_MARKET_RESEARCH.md`, `docs/research/`.

## 3. Rakip zayıflıkları → fırsat
Armut'un teklif-ücreti modeli (usta kaybı), hiçbir TR rakipte sabit fiyat/gerçek takvim/numarasız iletişim/konumla açılan kapı kodu/yapay zekâ analizi yok. Geride olduğumuz yerler: arz, SEO, marka, emanet/garanti → dar-derin Kozyatağı pilotu.

## 4. Yeni özellikler (bu oturum)
- **Yola çıkış Face ID** (Martı TAG kalıbı) + admin'de "Face ID ile yola çıktı" kaydı. (canlı)
- **1 saat önce hatırlatma** iki tarafa; pg_cron → site. (canlı, ilk koşum doğrulandı)
- **Admin canlı harita** sipariş dosyasında. (canlı)
- **İş sürerken konum zorunlu** (usta). (canlı)
- **Fuwi:** usta yoksa "Usta bul, bana dön"; usta soruları (iş nasıl gelir, takvim, hatırlatma); "usta gelmedi/iptal etti" cevabı. (ilki canlı, diğerleri PR #48)
- **FUWU Rescue:** usta işe başlamadan iptal edebilir; müşteriye bildirim + "Başka Usta Bul" (iptal eden usta listelenmez); admin usta iptal tablosu. (PR #48)
- **Ürün analitiği:** 14 standart olay (`product_events`, kişisel veri yok, kimlik 90 günde silinir) + **Kurucu paneli** (kullanıcı, huni, GMV/komisyon/katkı, iptal ve uyuşmazlık oranı, talep, süreler). (PR #48)
- **Vaka numarası** destek kaydında; **Safe Visit**: randevuyu yakınla paylaş (adres/kod yok). (PR #48)
- Uygulama ve PWA ikonlarında "HİZMET". (canlı; native build bekliyor)
- **FUWU Home "Evim"** (PR #50, canlı): tamamlanan hizmetler, tek dokunuşla yeniden al, isteğe bağlı 3/6/12 ay bakım hatırlatması (günlük pg_cron), favori ustalar. Konut verisi toplanmaz.
- **Doğrulanmış yorum + usta yanıtı** (PR #50, canlı): herkese açık yorum yalnızca tamamlanmış siparişten; usta bir kez, 600 karakter yanıt verir (araştırma: haksız puan şikâyeti).
- **Varış penceresi** sipariş ekranında (HH:MM–HH:MM+30). (PR #50, canlı)
- **AI maliyet ölçümü** (PR #50, canlı): her model çağrısının token sayıları `ai_usage`'a yazılır; kurucu panelinde çağrı/token, fiyat girilince USD (fiyatsız model 0 $ sayılmaz).

## 5. Düzeltilen mevcut özellikler
Tablet giriş görseli, CLS, Fuwi enjeksiyon kısa devre, 8 logo bağlantısı erişilebilirlik, küçük dokunma hedefleri, sabit alt çubuk altında içerik, e2e hidrasyon yarışları (3 test), kurucu paneli 430 px taşması (CI yakaladı), Evim 768–1023 px kesilen başlık/seçim (CI yakaladı), Evim'de sipariş başına sorgu (N+1) kaldırıldı.

## 6. Kapatılan güvenlik açıkları
Yeni P0/P1 bulunmadı. Bağımsız denetim P1'i (negatif katkı paneli düşürüyordu) ve 5 P2'yi (çelişkili iptal notu, iptal eden ustanın yeniden önerilmesi, Rescue filtresi, ödenmiş iptal/ekip/admin testleri, doküman iddiaları) kapattı. gitleaks CI tüm geçmişte temiz. PR #50 bağımsız denetimi: P1 (Evim'e menü bağlantısı yoktu) + 4 P2 kapatıldı. Semgrep (OWASP/JS/TS/secrets) ilk koşuda 20 bulgu → GitHub Action'lar commit SHA'ya sabitlendi, Dependabot 7 gün cooldown, test harness CORS; 0 bulgu. `FUWU_SECURITY_REPORT.md`.

## 7–9. Testler
`FUWU_TEST_REPORT.md`: 497 birim · 168 güvenlik · 77 mock · 536 entegrasyon · 112 migration × 3 mod (79 DB kontrolü) · pentest 82 · http 26 · kalite 24 yerel + CI 3 tarayıcı · e2e 46 (CI, Evim dolu fikstürle) · gitleaks · Semgrep · yük testi (yerel, DB'siz: 100 eşzamanlı 126–174 istek/sn). BLOCKED: AI eval (anahtar), native cihaz (hesap), CrUX (trafik). İki işçili e2e dalgalanması P2 (KNOWN_ISSUES #6).

## 10. Mobil ve masaüstü
PageSpeed mobil / ve /services: 100/100/100/100 (LCP 0,9 s, CLS ≤0,011). 14 genişlik × 3 tarayıcı yerleşim/axe CI kapısı. Native uygulama: ikonlar ve mağaza belgeleri hazır (`mobil-uygulama` repo `docs/STORE_SUBMISSION.md`), build kurucu hesaplarını bekliyor.

## 11. Kullanılan AI araçları
Claude Code (bu oturum), 4 araştırma alt ajanı + 2 bağımsız denetçi ajanı, Supabase MCP (prod migration), GitHub CLI, Playwright, axe, Lighthouse/PageSpeed, securityheaders.com, gitleaks + Semgrep + Dependabot (CI), autocannon (yük). Context7/CodeQL/PostHog eklenmedi (fayda/maliyet).

## 12. Maliyet
Yeni ücretli servis yok. pg_cron/pg_net Supabase içinde; analitik birinci taraf (PostHog yerine); gitleaks ücretsiz. AI bütçesi saatlik sınırlı.

## 13–14. Yayına alma
14 Ara: PR #47 → main `b6e6ee4` → https://www.fuwu.com.tr (doğrulandı). 15 Ara: PR #48 → bu rapor yazılırken CI'da; birleşince aynı adres. Prod DB: 20261214000100 uygulandı; 20261215000100/000200 PR #48 ile.

## 15. Mağaza
BLOCKED (hesaplar). Metinler, gizlilik etiketleri, inceleme notları, duman testi listesi hazır.

## 16. İlk müşteri ve ustalar
`FUWU_30_DAY_GROWTH_PLAN.md`: önce arz (saha + QR), site yönetimleri, Reels, mülakatlar; reklam yalnızca onayla.

## 17. Senin yapman gerekenler
`FUWU_FOUNDER_ACTIONS.md` (Netgsm, Leaked password protection, Search Console, şirket/iyzico, mağaza hesapları, garanti politikası, mülakatlar).

## Final durum
| Alan | Durum | Gerekçe |
|---|---|---|
| Web production readiness | READY | kapılar yeşil, canlı doğrulandı |
| Early access readiness | READY | site + Fuwi + ölçüm |
| Pilot operations readiness | CONDITIONAL | teknik hazır; yayında doğrulanmış usta yok |
| Commercial payment readiness | BLOCKED | şirket + iyzico canlı |
| iOS release readiness | BLOCKED | Apple hesabı + build |
| Android release readiness | BLOCKED | Play hesabı + build |
| Security readiness | READY | P0/P1 yok; kurucu ayarları bekliyor (leaked password) |
| Market validation readiness | CONDITIONAL | ~628 gerçek kayıt + ölçüm hazır; mülakat ve trafik yok |
