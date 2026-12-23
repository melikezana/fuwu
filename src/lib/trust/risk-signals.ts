/**
 * Kural tabanlı risk puanlama (admin paneli). Veri kaynağı: admin_trust_signals RPC'si (sayaç + kimlik, metin yok).
 * Neden kural, model değil: pilotta etiketli dolandırıcılık örneği yok; Airbnb Trust ekibinin de başlangıç
 * yaklaşımı basit sezgisel kurallar + anomali tespiti, veri birikince model eğitimi. Her sinyal admin için
 * "neden" cümlesi taşır; otomatik yaptırım yoktur, karar insanındır (human-in-the-loop).
 */
export type RiskSeverity = "low" | "medium" | "high";
export type RiskSignal = {
  kind: string;
  severity: RiskSeverity;
  subject: { type: "application" | "user" | "provider" | "order" | "review" | "address"; id: string };
  reason: string;
  score: number;
};

export type TrustSignalsRaw = {
  duplicate_phone_applications?: Array<{ application_id: string; status: string; other_applications: number; existing_providers: number }>;
  multi_pending_users?: Array<{ user_id: string; pending: number }>;
  thin_applications?: Array<{ application_id: string; no_photo: boolean; no_intro: boolean; experience_years: number; created_at: string }>;
  cancel_heavy_customers?: Array<{ customer_id: string; cancelled: number; total: number }>;
  cancel_heavy_providers?: Array<{ provider_id: string; cancelled: number; total: number }>;
  shared_addresses?: Array<{ address_key: string; customers: number; orders: number }>;
  instant_completions?: Array<{ order_id: string; provider_id: string; seconds: number }>;
  extra_heavy_orders?: Array<{ order_id: string; provider_id: string; total_minor: number; extras_minor: number }>;
  fresh_account_reviews?: Array<{ review_id: string; provider_id: string; rating: number; account_age_seconds: number }>;
  reviews_without_order?: Array<{ review_id: string; provider_id: string; rating: number }>;
};

const n = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : Number(value) || 0);
const arr = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
const lira = (minor: number) => `${Math.round(minor / 100).toLocaleString("tr-TR")} TL`;

export function scoreTrustSignals(raw: TrustSignalsRaw): RiskSignal[] {
  const out: RiskSignal[] = [];
  for (const row of arr<NonNullable<TrustSignalsRaw["duplicate_phone_applications"]>[number]>(raw.duplicate_phone_applications)) {
    const others = n(row.other_applications), providers = n(row.existing_providers);
    if (others === 0 && providers === 0) continue;
    out.push({
      kind: "duplicate_phone", severity: providers > 0 ? "high" : "medium", subject: { type: "application", id: String(row.application_id) },
      reason: providers > 0 ? "Bu telefon zaten kayıtlı bir ustaya ait; ikinci hesap olabilir." : `Aynı telefonla ${others} başvuru daha var.`,
      score: providers > 0 ? 80 : 50,
    });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["multi_pending_users"]>[number]>(raw.multi_pending_users)) {
    out.push({ kind: "multi_pending", severity: "medium", subject: { type: "user", id: String(row.user_id) }, reason: `Aynı hesaptan ${n(row.pending)} bekleyen başvuru.`, score: 40 });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["thin_applications"]>[number]>(raw.thin_applications)) {
    if (!(row.no_photo && row.no_intro)) continue;
    out.push({ kind: "thin_application", severity: "low", subject: { type: "application", id: String(row.application_id) }, reason: "Fotoğraf ve tanıtım yok; görüşmede doğrula.", score: 20 });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["cancel_heavy_customers"]>[number]>(raw.cancel_heavy_customers)) {
    const cancelled = n(row.cancelled), total = n(row.total), ratio = total ? cancelled / total : 0;
    out.push({
      kind: "customer_cancels", severity: cancelled >= 4 || ratio >= 0.75 ? "high" : "medium", subject: { type: "user", id: String(row.customer_id) },
      reason: `${total} siparişin ${cancelled} tanesini müşteri iptal etti.`, score: Math.min(90, 25 + cancelled * 15),
    });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["cancel_heavy_providers"]>[number]>(raw.cancel_heavy_providers)) {
    const cancelled = n(row.cancelled), total = n(row.total);
    out.push({
      kind: "provider_cancels", severity: cancelled >= 3 ? "high" : "medium", subject: { type: "provider", id: String(row.provider_id) },
      reason: `${total} siparişin ${cancelled} tanesini usta iptal etti; güvenilirlik düşüyor.`, score: Math.min(90, 30 + cancelled * 15),
    });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["shared_addresses"]>[number]>(raw.shared_addresses)) {
    out.push({ kind: "shared_address", severity: n(row.customers) >= 5 ? "high" : "medium", subject: { type: "address", id: String(row.address_key) }, reason: `Aynı adresi ${n(row.customers)} farklı müşteri kullandı (${n(row.orders)} sipariş).`, score: Math.min(90, 20 + n(row.customers) * 12) });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["instant_completions"]>[number]>(raw.instant_completions)) {
    const minutes = Math.max(0, Math.round(n(row.seconds) / 60));
    out.push({ kind: "instant_completion", severity: minutes < 3 ? "high" : "medium", subject: { type: "order", id: String(row.order_id) }, reason: `Varıştan ${minutes} dakika sonra "iş bitti"; gerçek iş yapılmamış olabilir.`, score: minutes < 3 ? 70 : 45 });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["extra_heavy_orders"]>[number]>(raw.extra_heavy_orders)) {
    out.push({ kind: "extra_heavy", severity: n(row.extras_minor) > 2 * n(row.total_minor) ? "high" : "medium", subject: { type: "order", id: String(row.order_id) }, reason: `Ek işler (${lira(n(row.extras_minor))}) sipariş tutarını (${lira(n(row.total_minor))}) aştı.`, score: 55 });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["fresh_account_reviews"]>[number]>(raw.fresh_account_reviews)) {
    out.push({ kind: "fresh_account_review", severity: n(row.rating) >= 5 ? "high" : "medium", subject: { type: "review", id: String(row.review_id) }, reason: `Hesap açıldıktan ${Math.max(1, Math.round(n(row.account_age_seconds) / 60))} dakika sonra ${n(row.rating)} yıldız; kendi kendine yorum olabilir.`, score: 60 });
  }
  for (const row of arr<NonNullable<TrustSignalsRaw["reviews_without_order"]>[number]>(raw.reviews_without_order)) {
    out.push({ kind: "review_without_order", severity: "high", subject: { type: "review", id: String(row.review_id) }, reason: `Bu ustadan hiç hizmet almadan ${n(row.rating)} yıldız verilmiş.`, score: 75 });
  }
  const order: Record<RiskSeverity, number> = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity] || b.score - a.score);
}

export function summarizeRisk(signals: RiskSignal[]) {
  return {
    high: signals.filter(s => s.severity === "high").length,
    medium: signals.filter(s => s.severity === "medium").length,
    low: signals.filter(s => s.severity === "low").length,
    byKind: Object.entries(signals.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.kind]: (acc[s.kind] ?? 0) + 1 }), {})).map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
  };
}

export const riskKindLabel: Record<string, string> = {
  duplicate_phone: "Aynı telefon, ikinci hesap",
  multi_pending: "Çoklu başvuru",
  thin_application: "Boş başvuru",
  customer_cancels: "Çok iptal eden müşteri",
  provider_cancels: "Çok iptal eden usta",
  shared_address: "Paylaşılan adres",
  instant_completion: "Anında iş bitti",
  extra_heavy: "Ek ücret şişirme",
  fresh_account_review: "Yeni hesaptan yorum",
  review_without_order: "Siparişsiz yorum",
};
