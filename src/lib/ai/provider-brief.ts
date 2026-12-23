import { retrieveKnowledge, type RetrievedFault } from "@/lib/ai/knowledge";
import type { AssistantCategory } from "@/lib/ai/assistant-schema";
import { detectCategory } from "@/lib/ai/fallback-analysis";

/**
 * Usta için Fuwi notu: siparişin hizmet adı + kapsam metninden bilgi tabanındaki arızayı bulur; olası nedenleri,
 * önce bakılacakları, muhtemel malzemeyi ve fiyatı etkileyen değişkenleri tek ekranda verir. Kural tabanlıdır
 * (model gerekmez), müşteri metni modele gönderilmez. Kesin teşhis değildir; başlıkta bunu söyler.
 */
export type ProviderBrief = {
  faultId: string;
  title: string;
  risk: RetrievedFault["fault"]["risk"];
  likelyCauses: string[];
  checkFirst: string[];
  askCustomer: string[];
  materials: string[];
  priceFactors: string[];
  afterChecks: string[];
  /** Müşteriye kapıda söylenebilecek sade açıklama (güven cümlesi). */
  plainForCustomer: string;
};

export function buildProviderBrief(input: { serviceName: string; variantName?: string | null; scope?: string | null; category?: AssistantCategory | null }): ProviderBrief | null {
  const text = [input.serviceName, input.variantName ?? "", input.scope ?? ""].filter(Boolean).join(". ");
  const hint = input.category && input.category !== "unknown" ? input.category : detectCategory(text);
  const [top] = retrieveKnowledge(text, hint === "unknown" ? null : hint, 1);
  if (!top || top.score < 2) return null;
  const fault = top.fault;
  return {
    faultId: fault.id,
    title: fault.title,
    risk: fault.risk,
    likelyCauses: fault.causes.slice(0, 4),
    checkFirst: fault.safeChecks.slice(0, 3),
    askCustomer: fault.questions.slice(0, 3),
    materials: (fault.materials ?? []).slice(0, 5),
    priceFactors: fault.priceFactors.slice(0, 3),
    afterChecks: fault.afterChecks.slice(0, 3),
    plainForCustomer: `Bu tür şikâyette en sık neden ${fault.causes[0]?.toLocaleLowerCase("tr-TR") ?? "aşınma"}; yerinde bakıp sana net söyleyeceğim, kapsam dışına çıkarsa önce onayını alırım.`,
  };
}
