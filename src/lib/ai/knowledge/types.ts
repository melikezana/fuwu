import type { AssistantCategory } from "@/lib/ai/assistant-schema";

/**
 * FUWU alan bilgi tabanı (Fuwi'nin "ders kitabı").
 *
 * Katmanlar: temel kavramlar → sık arızalar (belirti, neden, ayrım) → risk ve acil durum → teşhis soruları →
 * kullanıcının güvenle yapabileceği kontroller → yalnızca ustanın yapacağı işler → malzeme, kapsam, fiyatı
 * etkileyen değişkenler → iş sonrası kontrol.
 *
 * Kurallar:
 *  - Bilgi doğrulanabilir kaynaklara dayanır (her kategori `sources` taşır: kaynak, erişim tarihi, güvenilirlik).
 *  - Hiçbir kayıt kesin teşhis değildir; Fuwi bunu "olası neden" olarak kullanır.
 *  - Gaz, pano içi, cihaz içi ve yük taşıyan yapı müdahaleleri her zaman `proOnly` içindedir; `safeChecks` yalnızca
 *    geri alınabilir, aletsiz, enerjisiz kontrollerdir.
 *  - Fiyat alanı yalnızca "neyin fiyatı değiştirdiğini" anlatır; rakam içermez (fiyatı hizmet sayfası ve usta belirler).
 *  - Metinler modele dayanak olarak verilir; kullanıcıya birebir kopyalanmaz. Türkçe, sade, "sen" dili.
 */

export type RiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export type KnowledgeSource = {
  title: string;
  url?: string;
  /** ISO tarih: bilgi en son ne zaman kontrol edildi. */
  accessed: string;
  reliability: "resmi" | "uretici" | "meslek-standardi" | "uzman-derleme";
};

export type FaultEntry = {
  id: string;
  title: string;
  /** Sadeleştirilmiş metinde (foldText) aranır; biri eşleşirse kayıt adaydır. */
  patterns: RegExp[];
  /** Kullanıcının anlatacağı belirtiler (eşleşme puanı ve teşhis için). */
  symptoms: string[];
  causes: string[];
  /** Benzer belirtilerle karışan durumlar ve ayırt edici ipucu. */
  differentials?: string[];
  risk: RiskLevel;
  /** true: normal satın alma akışından önce güvenlik uyarısı gösterilir. */
  emergency?: boolean;
  questions: string[];
  safeChecks: string[];
  proOnly: string[];
  materials?: string[];
  scope: string[];
  priceFactors: string[];
  afterChecks: string[];
  /** Kaynak kütüğü kimlikleri (src/lib/ai/knowledge/sources.ts). Yabancı kaynak varsa bir TR kaynağı da eşlik eder. */
  sourceIds?: string[];
  /** Kayıt düzeyinde inceleme; yoksa kategorinin incelemesi geçerlidir. Taslak kayıt production'da geri getirilmez. */
  review?: KnowledgeReview;
  /** Riskli durumda müşteriye verilecek güvenli yönlendirme (acil kayıtlarda zorunlu; 112/187/186 gibi resmî hatlar). */
  safeRouting?: string;
};

export type ReviewStatus = "verified" | "draft";
/** İnceleme kaydı: kim, ne zaman, neye dayanarak doğruladı. "verified" olmayan bilgi production'a çıkmaz. */
export type KnowledgeReview = { status: ReviewStatus; date: string; by: string; note?: string };

export type CategoryKnowledge = {
  category: Exclude<AssistantCategory, "unknown">;
  label: string;
  /** Temel kavramlar: modelin ve ustanın ortak dili. */
  concepts: string[];
  /** Kategoriye özgü acil durum tetikleyicileri (fold edilmiş metinde aranır). */
  emergencyTriggers: RegExp[];
  faults: FaultEntry[];
  sources: KnowledgeSource[];
  version: string;
  /** Kategorinin tamamı için varsayılan inceleme durumu; kayıt kendi `review` alanıyla bunu geçersiz kılabilir. */
  review: KnowledgeReview;
};
