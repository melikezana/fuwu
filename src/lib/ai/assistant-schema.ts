import { scrubAssistantText } from "@/lib/ai/guardrails";

export const assistantCategories = [
  "electric",
  "plumbing",
  "cleaning",
  "white_goods",
  "locksmith",
  "painting",
  "furniture",
  "moving",
  "pool_garden",
  "renovation",
  "unknown",
] as const;

export const assistantUrgencies = ["low", "medium", "high", "emergency"] as const;

export type AssistantCategory = (typeof assistantCategories)[number];
export type AssistantUrgency = (typeof assistantUrgencies)[number];

export type AssistantAnalysis = {
  summary: string;
  likelyIssue: string;
  category: AssistantCategory;
  urgency: AssistantUrgency;
  confidence: number;
  safeFirstSteps: string[];
  avoidDoing: string[];
  professionalNeeded: boolean;
  emergencyMessage: string | null;
  followUpQuestions: string[];
  providerSearchRecommended: boolean;
  /** Sunucuda kurallarla belirlenir (modelden istenmez): LOW | MODERATE | HIGH | CRITICAL. */
  riskLevel?: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  /** CRITICAL'de satın alma akışından önce gösterilen uyarı. */
  emergencyWarning?: string | null;
  /** Cevaba dayanak olan bilgi tabanı kayıt kimlikleri (şeffaflık ve değerlendirme için). */
  knowledgeRefs?: string[];
};

export type RecommendedProvider = {
  id: string;
  name: string;
  category: string;
  district: string;
  rating: number | null;
  reviewCount: number | null;
  verified: boolean;
  availability: string | null;
  responseTime: string | null;
  startingPrice: string | null;
  distanceKm: number | null;
  profileImageUrl: string | null;
  profileHref: string;
  bookingHref: string;
};

export type AssistantAnalyzeResponse = {
  analysis: AssistantAnalysis;
  cached: boolean;
  /** true: yapay zekâya ulaşılamadı, kural tabanlı hızlı değerlendirme döndü. */
  degraded?: boolean;
  /** Yapay zekâya ulaşılamadı ve fotoğraf değerlendirilemedi (kural katmanı metni okur, görseli okuyamaz). */
  imageIgnored?: boolean;
  /** Mesajda özel nitelikli kişisel veri (sağlık, inanç, köken…) vardı; modele gitmeden maskelendi. Fuwi kullanıcıya kısa not gösterir. */
  specialDataRedacted?: boolean;
  services?: import("@/lib/ai/service-recommendations").RecommendedService[];
  /** Fuwi'nin seçtiği en iyi ustalar (ilçe biliniyorsa): en yakın saat, puan ve fiyata göre sıralı. */
  matches?: import("@/lib/ai/assistant-match").AssistantMatch[];
  conversationId: string | null;
  imageReference: string | null;
  providers: RecommendedProvider[];
};

export const assistantAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "likelyIssue",
    "category",
    "urgency",
    "confidence",
    "safeFirstSteps",
    "avoidDoing",
    "professionalNeeded",
    "emergencyMessage",
    "followUpQuestions",
    "providerSearchRecommended",
  ],
  properties: {
    summary: {
      type: "string",
      maxLength: 900,
    },
    likelyIssue: {
      type: "string",
      maxLength: 220,
    },
    category: {
      type: "string",
      enum: assistantCategories,
    },
    urgency: {
      type: "string",
      enum: assistantUrgencies,
    },
    confidence: {
      type: "number",
      minimum: 0,
      maximum: 1,
    },
    safeFirstSteps: {
      type: "array",
      maxItems: 5,
      items: {
        type: "string",
        maxLength: 180,
      },
    },
    avoidDoing: {
      type: "array",
      maxItems: 5,
      items: {
        type: "string",
        maxLength: 180,
      },
    },
    professionalNeeded: {
      type: "boolean",
    },
    emergencyMessage: {
      type: ["string", "null"],
      maxLength: 360,
    },
    followUpQuestions: {
      type: "array",
      maxItems: 3,
      items: {
        type: "string",
        maxLength: 160,
      },
    },
    providerSearchRecommended: {
      type: "boolean",
    },
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAssistantCategory(value: unknown): value is AssistantCategory {
  return assistantCategories.includes(value as AssistantCategory);
}

function isAssistantUrgency(value: unknown): value is AssistantUrgency {
  return assistantUrgencies.includes(value as AssistantUrgency);
}

// Model çıktısı güvenilmez veridir: iletişim bilgisi, bağlantı, işaretleme ve görünmez
// karakterler kullanıcıya ulaşmadan temizlenir (bkz. guardrails.ts).
function normalizeText(value: unknown, maxLength: number) {
  return typeof value === "string" ? scrubAssistantText(value).slice(0, maxLength).trim() : "";
}

function normalizeTextList(value: unknown, maxItems: number, maxLength: number) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => normalizeText(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

/**
 * Model çıktısında boolean yalnızca true/false (ya da "true"/"false" metni) kabul edilir; "false" metni, 0/1,
 * "evet" gibi değerler eskiden Boolean() ile yanlış yorumlanıyordu (AI denetimi, 23 Aralık). Belirsizlikte güvenli
 * varsayılan: usta gerekli = true, usta araması = false.
 */
export function strictBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "true") return true;
    if (v === "false") return false;
  }
  return fallback;
}

function normalizeConfidence(value: unknown) {
  const confidence = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(confidence)) {
    return 0;
  }

  return Math.min(1, Math.max(0, confidence));
}

export function parseAssistantAnalysis(value: unknown): AssistantAnalysis | null {
  if (!isRecord(value)) {
    return null;
  }

  const summary = normalizeText(value.summary, 900);
  const likelyIssue = normalizeText(value.likelyIssue, 220);
  const category = value.category;
  const urgency = value.urgency;

  if (!summary || !likelyIssue || !isAssistantCategory(category) || !isAssistantUrgency(urgency)) {
    return null;
  }

  return {
    summary,
    likelyIssue,
    category,
    urgency,
    confidence: normalizeConfidence(value.confidence),
    safeFirstSteps: normalizeTextList(value.safeFirstSteps, 5, 180),
    avoidDoing: normalizeTextList(value.avoidDoing, 5, 180),
    professionalNeeded: strictBoolean(value.professionalNeeded, true),
    emergencyMessage:
      value.emergencyMessage === null ? null : normalizeText(value.emergencyMessage, 360) || null,
    followUpQuestions: normalizeTextList(value.followUpQuestions, 3, 160),
    providerSearchRecommended: strictBoolean(value.providerSearchRecommended, false),
  };
}
