import { api } from "./api";

export type FuwiAnalysis = {
  summary: string;
  likelyIssue: string;
  category: string;
  urgency: "low" | "medium" | "high" | "emergency";
  safeFirstSteps: string[];
  avoidDoing: string[];
  professionalNeeded: boolean;
  emergencyMessage: string | null;
  followUpQuestions: string[];
};

export type FuwiService = { id: string; name: string; description: string; startingPriceMinor: number | null; offerCount: number };

export type FuwiResponse = {
  analysis: FuwiAnalysis;
  services?: FuwiService[];
  conversationId: string | null;
  degraded?: boolean;
};

export type FuwiTurn = { role: "user" | "assistant"; content: string };

/** Web'deki Fuwi ile aynı uç: metin ve/veya fotoğraf gönderilir, güvenli ilk adımlar ve uygun hizmet döner. */
export async function askFuwi(input: {
  message: string;
  image?: { uri: string; mimeType: string } | null;
  history: FuwiTurn[];
  conversationId: string | null;
  /** İlçe adı: sunucu bu ilçeye hizmet veren en iyi ustayı ve en yakın saati de döndürür. */
  district?: string | null;
  /** Yanıt dili (tr, en, ar, ru); varsayılan Türkçe. */
  locale?: string;
  /** Müşterinin konumu (ustalara yaklaşık uzaklık için; sunucuda saklanmaz). */
  point?: { lat: number; lng: number } | null;
}): Promise<FuwiResponse> {
  const form = new FormData();
  form.append("message", input.message);
  form.append("history", JSON.stringify(input.history.slice(-8)));
  if (input.conversationId) form.append("conversationId", input.conversationId);
  if (input.district) form.append("district", input.district);
  if (input.locale) form.append("locale", input.locale);
  if (input.point) { form.append("latitude", String(input.point.lat)); form.append("longitude", String(input.point.lng)); }
  if (input.image) {
    const ext = input.image.mimeType.split("/")[1] ?? "jpg";
    // React Native FormData dosya biçimi: { uri, name, type }.
    form.append("image", { uri: input.image.uri, name: `foto.${ext}`, type: input.image.mimeType } as unknown as Blob);
  }
  return api<FuwiResponse>("/api/ai-assistant/analyze", { method: "POST", form });
}
