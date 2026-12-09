// İstemci bileşenleri de kullanır: bu dosya sunucu modülü içe aktarmaz.
export const SUPPORT_CATEGORIES = ["order", "payment", "provider_application", "account", "complaint", "technical", "other"] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, string> = {
  order: "Sipariş",
  payment: "Ödeme ve iade",
  provider_application: "Usta başvurusu",
  account: "Hesap ve veri",
  complaint: "Şikâyet",
  technical: "Teknik sorun",
  other: "Diğer",
};
export type SupportUrgency = "high" | "normal" | "low";
export const SUPPORT_URGENCY_LABELS: Record<SupportUrgency, string> = { high: "Öncelikli", normal: "Normal", low: "Düşük" };

export type SupportDraft = {
  category: SupportCategory;
  urgency: SupportUrgency;
  summary: string;
  reply: string;
  missing: string[];
  source: "ai" | "rules";
};

