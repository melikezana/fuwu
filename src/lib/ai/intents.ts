import type { AssistantAnalysis } from "@/lib/ai/assistant-schema";
import { appRoutes } from "@/lib/constants/navigation";

// Fuwi'nin yapay zekâya gitmeden yanıtladığı yönlendirme niyetleri (OpenAI'ye ulaşılamasa da çalışır).
// Arıza tarifi değil, bir akışa yönlendirme isteyen cümleler: "usta olmak istiyorum", "siparişim nerede"…
export type AssistantAction = { type: "provider_application" | "orders" | "support"; href: string; label: string };
export type AssistantIntent = { analysis: AssistantAnalysis; action: AssistantAction };

const fold = (value: string) => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");

const providerPatterns = [/usta (olmak|olabilir|olucam|olacagim|olarak (calis|kayit|basvur))/, /\busta ol\b/, /(usta|esnaf|hizmet veren|teknisyen) (basvuru|kaydi|kayit)/, /fuwu('?da|da|ya) (calis|is yap|hizmet ver|kayit)/, /hizmet vermek istiyorum/, /(is|musteri) almak istiyorum/];
const orderPatterns = [/siparis(im)? (nerede|ne durumda|takip)/, /usta(m)? (nerede|gelmedi|gec kaldi)/];

const base: Omit<AssistantAnalysis, "summary" | "likelyIssue" | "safeFirstSteps" | "followUpQuestions"> = {
  category: "unknown", urgency: "low", confidence: 0.95, avoidDoing: [], professionalNeeded: false, emergencyMessage: null, providerSearchRecommended: false,
};

export function detectAssistantIntent(message: string): AssistantIntent | null {
  const text = fold(message);
  if (providerPatterns.some(pattern => pattern.test(text))) {
    return {
      analysis: {
        ...base,
        summary: "Harika! FUWU'da usta olarak hizmet satmak için dört kısa adım var; ben sana adım adım eşlik edeceğim.",
        likelyIssue: "Usta başvurusu",
        safeFirstSteps: [
          "1. Hangi hizmeti verdiğini seç (tesisat, elektrik, temizlik…).",
          "2. Çalıştığın ilçeyi seç.",
          "3. Ad soyad ve telefonunu yaz; telefonuna doğrulama gelir.",
          "4. Aydınlatma metnini onayla ve başvuruyu gönder. Onaydan sonra Usta Paneli'nden belgelerini, fiyatlarını ve çalışma saatlerini eklersin.",
        ],
        followUpQuestions: ["Hangi hizmeti veriyorsun?", "Hangi ilçede çalışıyorsun?"],
      },
      action: { type: "provider_application", href: appRoutes.providerApplication, label: "Usta başvurusuna başla" },
    };
  }
  if (orderPatterns.some(pattern => pattern.test(text))) {
    return {
      analysis: { ...base, summary: "Siparişinin durumunu, ustanın haritadaki konumunu ve kapı kodunu Siparişlerim'de görebilirsin. Ustana uygulama içinden yazabilir ya da uygulama numarasıyla arayabilirsin.", likelyIssue: "Sipariş takibi", safeFirstSteps: ["Siparişlerim'i aç ve aktif siparişine dokun."], followUpQuestions: [] },
      action: { type: "orders", href: appRoutes.orders, label: "Siparişlerimi aç" },
    };
  }
  return null;
}
