import { describe, expect, it } from "vitest";
import { CONCISE, conciseAnalysis, shorten } from "@/lib/ai/concise";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { buildFallbackAnalysis } from "@/lib/ai/fallback-analysis";
import type { AssistantAnalysis } from "@/lib/ai/assistant-schema";

const base: AssistantAnalysis = { summary: "", likelyIssue: "", category: "plumbing", urgency: "medium", confidence: 0.8, safeFirstSteps: [], avoidDoing: [], professionalNeeded: true, emergencyMessage: null, followUpQuestions: [], providerSearchRecommended: true };
const words = (text: string) => text.trim().split(/\s+/).length;

describe("Fuwi kısa konuşur", () => {
  it("uzun özeti cümle sonunda keser, yarım cümle bırakmaz", () => {
    const long = "Musluğun altındaki conta aşınmış olabilir. Bu durumda su damlatması normaldir ve zamanla artar. Ayrıca batarya gövdesinde çatlak da olabilir, bu yüzden yerinde bakılması gerekir. Usta gelene kadar vanayı kapatabilirsin.";
    const short = shorten(long, CONCISE.summary);
    expect(short.length).toBeLessThanOrEqual(CONCISE.summary);
    expect(short).toBe("Musluğun altındaki conta aşınmış olabilir. Bu durumda su damlatması normaldir ve zamanla artar.");
    expect(shorten("Kısa cümle.", 140)).toBe("Kısa cümle.");
  });
  it("tek uzun cümleyi sözcük sınırında keser", () => {
    const text = shorten(`${"çok uzun bir açıklama ".repeat(20)}`, 60);
    expect(text.length).toBeLessThanOrEqual(61);
    expect(text.endsWith(".")).toBe(true);
    expect(text).not.toMatch(/\s\.$/);
  });
  it("usta gerekiyorsa adım listesi göstermez, tek soru bırakır", () => {
    const result = conciseAnalysis({ ...base, summary: "Su kaçağı olabilir. ".repeat(20), safeFirstSteps: ["Vanayı kapat", "Yeri kurula", "Fotoğraf çek", "Bekle"], avoidDoing: ["a", "b", "c", "d"].map(x => `${x} yapma`), followUpQuestions: ["Su hâlâ akıyor mu?", "Hangi ilçedesin?", "Kaç gündür?"] });
    expect(result.summary.length).toBeLessThanOrEqual(CONCISE.summary);
    expect(result.safeFirstSteps).toEqual([]);
    expect(result.avoidDoing).toHaveLength(2);
    expect(result.followUpQuestions).toEqual(["Su hâlâ akıyor mu?"]);
  });
  it("müşterinin kendi yapabileceği işte en fazla üç kısa adım kalır", () => {
    const result = conciseAnalysis({ ...base, professionalNeeded: false, safeFirstSteps: ["Ampulü soğumaya bırak", "Sigortayı kapat", "Eski ampulü çevirerek çıkar", "Yenisini tak", "Sigortayı aç"] });
    expect(result.safeFirstSteps).toHaveLength(3);
    for (const step of result.safeFirstSteps) expect(step.length).toBeLessThanOrEqual(CONCISE.step + 1);
  });
  it("acil durumda güvenlik mesajını ve adımları kısaltmaz", () => {
    const message = "Gaz kokusu varsa elektrik düğmesine, zile ve çakmağa dokunma; kapı ve pencereyi aç, binadan çık ve dışarıdan 187'yi ara. ".repeat(2).trim();
    const result = conciseAnalysis({ ...base, urgency: "emergency", emergencyMessage: message, safeFirstSteps: ["Binadan çık", "187'yi ara"] });
    expect(result.emergencyMessage).toBe(message);
    expect(result.safeFirstSteps).toEqual(["Binadan çık", "187'yi ara"]);
  });
  it("'usta bul' cevabı tek kısa sorudur", () => {
    const intent = detectAssistantIntent("bana usta bul");
    expect(intent?.action.type).toBe("find_provider");
    expect(words(intent!.analysis.summary)).toBeLessThanOrEqual(8);
    expect(intent!.analysis.followUpQuestions).toEqual(["Ne iş var?"]);
  });
  it("kural tabanlı yedek cevaplar da sınırı aşmaz", () => {
    for (const message of ["musluk damlatıyor", "sigorta sürekli atıyor", "kombi sıcak su vermiyor", "2+1 ev temizletcem", "duvar nem yaptı", "ampul değiştirmek istiyorum", "klima soğutmuyor", "kapıda kaldım"]) {
      const result = conciseAnalysis(buildFallbackAnalysis({ message }));
      expect(result.summary.length, message).toBeLessThanOrEqual(CONCISE.summary + 1);
      expect(result.summary.length, message).toBeGreaterThan(0);
      expect(result.followUpQuestions.length, message).toBeLessThanOrEqual(1);
      expect(result.safeFirstSteps.length, message).toBeLessThanOrEqual(3);
      if (result.professionalNeeded && result.urgency !== "emergency") expect(result.safeFirstSteps, message).toEqual([]);
    }
  });
});

describe("başlıkta yalnızca sorunun adı", () => {
  it("noktalı virgül, iki nokta ve parantez sonrası atılır", () => {
    const issue = (likelyIssue: string) => conciseAnalysis({ ...base, likelyIssue }).likelyIssue;
    expect(issue("Tesisat arızası; belirtiler bilinmiyor")).toBe("Tesisat arızası");
    expect(issue("Sigorta atması (olası kaçak)")).toBe("Sigorta atması");
    expect(issue("Musluk damlatması")).toBe("Musluk damlatması");
  });
});
