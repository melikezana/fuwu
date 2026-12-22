import { describe, expect, it } from "vitest";
import { buildFallbackAnalysis } from "@/lib/ai/fallback-analysis";
import { answerPlatformQuestion, fuwuKnowledgePrompt, isPlatformQuestion } from "@/lib/ai/fuwu-knowledge";
import { homePlaybooks, matchPlaybook } from "@/lib/ai/home-playbooks";
import { parseAssistantAnalysis } from "@/lib/ai/assistant-schema";
import { openAiOutputBudget, openAiReasoningEffort, buildOpenAiPayload, DEFAULT_AI_MODELS } from "@/lib/ai/model-gateway";

// Fuwi'nin bilgi tabanı: platform soruları doğru ve tutarlı cevaplanır, arıza ve acil durumlar bu kısayola takılmaz.
describe("Fuwi · FUWU bilgi tabanı", () => {
  const ask = (text: string, card = false) => answerPlatformQuestion(text, card);

  it("platform sorularını yapay zekâya gitmeden doğru konuyla yanıtlar", () => {
    expect(ask("Ödemeyi nasıl yapıyorum?")?.analysis.summary).toMatch(/nakit|IBAN/);
    expect(ask("kartla ödeyebilir miyim")?.analysis.summary).toMatch(/nakit|IBAN/);
    expect(ask("Kapı kodu gelmedi")).toMatchObject({ analysis: { likelyIssue: "Kapı kodu" }, action: { type: "orders" } });
    expect(ask("Face ID ne işe yarıyor?")?.analysis.likelyIssue).toBe("Face ID doğrulaması");
    expect(ask("Siparişimi iptal edebilir miyim?")?.analysis.likelyIssue).toBe("İptal ve saat değişikliği");
    expect(ask("sen kimsin")?.analysis.likelyIssue).toBe("Fuwi kim");
    expect(ask("Hangi ilçelerde hizmet var?")?.analysis.summary).toMatch(/İstanbul/);
    expect(ask("Ustalar güvenilir mi?")?.analysis.likelyIssue).toBe("Ustaların güvenilirliği");
    expect(ask("Ustaya nasıl mesaj atarım")?.analysis.likelyIssue).toBe("Ustayla iletişim");
    expect(ask("şikayet etmek istiyorum")?.action?.type).toBe("support");
    expect(ask("Hesabımı nasıl silerim")?.analysis.likelyIssue).toBe("Hesap ve giriş");
    expect(ask("Kazancımı nasıl alırım?")?.analysis.summary).toMatch(/IBAN/);
  });

  it("ustanın sorularını anahtar kelimeyle doğru konuya yönlendirir, müşteri sorusunu ustaya kaptırmaz", () => {
    expect(ask("İşler nasıl gelir?")?.analysis.likelyIssue).toBe("Usta: işler nasıl gelir");
    expect(ask("nasıl müşteri bulurum")?.analysis.likelyIssue).toBe("Usta: işler nasıl gelir");
    expect(ask("teklif vermek zorunda mıyım")?.analysis.summary).toMatch(/Teklif vermezsin/);
    expect(ask("Takvimimi nasıl ayarlarım?")?.analysis.likelyIssue).toBe("Usta: takvim ve çalışma saatleri");
    expect(ask("çalışma saatlerimi değiştirmek istiyorum")?.analysis.likelyIssue).toBe("Usta: takvim ve çalışma saatleri");
    expect(ask("randevumu unutursam hatırlatma gelir mi")?.analysis.likelyIssue).toBe("Randevu hatırlatması");
    expect(ask("Face ID ne işe yarıyor?")?.analysis.summary).toMatch(/yola çıkmadan/);
    expect(ask("usta istiyorum ne zaman gelir")?.analysis.likelyIssue).not.toBe("Usta: işler nasıl gelir");
    expect(ask("Ustam ne zaman gelir")?.analysis.likelyIssue).not.toBe("Usta: işler nasıl gelir");
    expect(ask("usta gelmedi ne yapacağım")?.analysis.likelyIssue).toBe("Usta gelmezse / iptal ederse");
    expect(ask("ustam randevuyu iptal etti")?.analysis.summary).toMatch(/Başka Usta Bul/);
  });

  it("FUWU'yu vizyonuyla anlatır, usta belgelerini sayar, olmayan özelliği vaat etmez", () => {
    expect(ask("FUWU nedir?")?.analysis.likelyIssue).toBe("FUWU nedir");
    expect(ask("Armut'tan farkı ne?")?.analysis.summary).toMatch(/pazarlık yok/);
    expect(ask("fuwu ustası ne zaman gelir")?.analysis.likelyIssue).not.toBe("FUWU nedir");
    expect(ask("Hangi belgeler gerekli?")?.analysis.summary).toMatch(/adli sicil/);
    expect(ask("ustalık şartları neler")?.analysis.likelyIssue).toBe("Usta başvurusunda istenen belgeler");
    expect(ask("ustaya ne kadar ücret ödeyeceğim")?.analysis.likelyIssue).not.toBe("Usta başvurusunda istenen belgeler");
    expect(answerPlatformQuestion("Giriş yapamıyorum", false, { sms: false, commission: 10, customerFee: 5 })?.analysis.summary).not.toMatch(/telefonuna/);
    expect(answerPlatformQuestion("Giriş yapamıyorum", false, { sms: true, commission: 10, customerFee: 5 })?.analysis.summary).toMatch(/telefonuna/);
    expect(ask("Ustamı arayabilir miyim?")?.analysis.summary).toMatch(/görünmez/);
    expect(fuwuKnowledgePrompt(false, { sms: false, commission: 10, customerFee: 5 })).toMatch(/VİZYONU/);
  });

  it("iş sırasında ek işi (Martı TAG ek durak gibi) onaysız eklenmez diye anlatır", () => {
    for (const q of ["Usta ek iş çıkarsa ne olur?", "tamir sırasında başka arıza çıkarsa ekleyebilir mi", "ekstra parça gerekirse fiyat değişir mi"]) {
      expect(ask(q)?.analysis.likelyIssue).toBe("İş sırasında ek iş");
      expect(ask(q)?.analysis.summary).toMatch(/onaylamadan tutara eklenmez/);
    }
    expect(ask("ek ücret var mı")?.analysis.likelyIssue).toBe("Fiyat ve ek ücret");
  });

  it("pilot dönemde komisyon ve hizmet bedeli 0 ise Fuwi bunu söyler, oran uydurmaz", () => {
    const pilot = { sms: false, commission: 0, customerFee: 0 };
    expect(answerPlatformQuestion("Hangi belgeler gerekli?", false, pilot)?.analysis.summary).toMatch(/pilot dönemde komisyon da yok/);
    expect(answerPlatformQuestion("Hangi belgeler gerekli?", false, pilot)?.analysis.summary).not.toMatch(/%10/);
    expect(answerPlatformQuestion("Ek ücret çıkar mı?", false, pilot)?.analysis.summary).toMatch(/hizmet bedeli yok/);
    expect(answerPlatformQuestion("Hangi belgeler gerekli?", false, { ...pilot, commission: 12 })?.analysis.summary).toMatch(/%12 komisyon/);
  });

  it("kart ödemesi açılınca cevap kendiliğinden değişir", () => {
    expect(ask("Ödeme nasıl oluyor?", true)?.analysis.summary).toMatch(/iyzico/);
    expect(ask("Ödeme nasıl oluyor?", false)?.analysis.summary).not.toMatch(/iyzico|güvencede/);
  });

  it("arıza anlatan ya da acil mesajları kısayola almaz", () => {
    expect(ask("Lavabo tıkandı ödeme nasıl olacak")).toBeNull();
    expect(ask("Gaz kokusu var ödeme sonra")).toBeNull();
    expect(ask("Kombinin basıncı düştü")).toBeNull();
    expect(ask("merhaba")).toBeNull();
    expect(isPlatformQuestion("Klima soğutmuyor")).toBe(false);
    expect(isPlatformQuestion("kapı kodu nerede")).toBe(true);
  });

  it("cevaplar katı şemaya uyar ve iletişim bilgisi içermez", () => {
    for (const text of ["Ödeme nasıl?", "Kapı kodu nedir", "İptal ederim", "Face ID", "sen kimsin", "fiyatlar neden sabit"]) {
      const result = ask(text);
      expect(result, text).not.toBeNull();
      expect(parseAssistantAnalysis(result!.analysis), text).not.toBeNull();
      expect(result!.analysis.summary).not.toMatch(/@|https?:|\b0?5\d{2}[\s-]?\d{3}/);
    }
  });

  it("modele giden talimat bilgi tabanını, kategori rehberini ve uzman notlarını içerir", () => {
    const prompt = fuwuKnowledgePrompt(false);
    expect(prompt).toMatch(/Kapı kodu/);
    expect(prompt).toMatch(/white_goods: klima, kombi/);
    expect(prompt).toMatch(/Kombi su basıncı düşük/);
    expect(prompt).toMatch(/nakit/);
    expect(prompt).not.toMatch(/iyzico/);
    expect(prompt).not.toMatch(/@|https?:/);
  });
});

describe("Fuwi · ev arızası uzman notları", () => {
  const id = (text: string) => matchPlaybook(text)?.id ?? null;

  it("günlük Türkçe tariflerden doğru soruna eşler", () => {
    expect(id("Kombinin basıncı 0,5 bara düştü")).toBe("combi-pressure");
    expect(id("kombi E1 hatası veriyor sıcak su yok")).toBe("combi-fault");
    expect(id("Peteklerin üstü soğuk altı sıcak")).toBe("radiator-cold");
    expect(id("Sigorta sürekli atıyor")).toBe("breaker-trips");
    expect(id("Evde hiç elektrik yok")).toBe("power-outage");
    expect(id("Banyo lavabosu tıkandı su gitmiyor")).toBe("drain-clog");
    expect(id("Lavabonun altından su damlıyor")).toBe("sink-leak");
    expect(id("Klozet durmadan su akıtıyor")).toBe("toilet-running");
    expect(id("Klima su damlatıyor")).toBe("ac");
    expect(id("Çamaşır makinesi suyu boşaltmıyor")).toBe("washer");
    expect(id("Kapıda kaldım anahtar içeride")).toBe("lockout");
    expect(id("Tavandan su damlıyor")).toBe("ceiling-leak");
    expect(id("Yatak odasında duvarda küf var")).toBe("mold");
    expect(id("Borular dondu su gelmiyor")).toBe("frozen-pipe");
    expect(id("Bu önemli bir soru")).toBeNull();
    expect(id("fotoğrafını duvara astım")).not.toBe("tv-mount");
  });

  it("yedek değerlendirme soruna özel güvenli adımlar verir, acil durumu asla ezmez", () => {
    const pressure = buildFallbackAnalysis({ message: "Kombinin basıncı düştü" });
    expect(pressure).toMatchObject({ category: "white_goods", providerSearchRecommended: true });
    expect(pressure.safeFirstSteps.join(" ")).toMatch(/bar/);
    expect(buildFallbackAnalysis({ message: "Kombiden gaz kokusu geliyor" }).urgency).toBe("emergency");
    expect(buildFallbackAnalysis({ message: "Birkaç koli ve buzdolabı taşınacak" }).category).toBe("moving");
    // 23 Aralık: "üstü soğuk, altı sıcak" petekte havadır → küçük iş (kendin hava al); geçmişten de bulunur.
    const bleed = buildFallbackAnalysis({ message: "evet Kadıköy", history: ["Peteklerin üstü soğuk"] });
    expect(bleed.likelyIssue).toBe("Petek üstü soğuk, altı sıcak");
    expect(bleed.professionalNeeded).toBe(false);
    expect(buildFallbackAnalysis({ message: "evet Kadıköy", history: ["Petekler hiç ısınmıyor"] }).likelyIssue).toBe("Petek ısınmıyor");
  });

  it("hiçbir uzman notu tehlikeli müdahale önermez ve şemaya uyar", () => {
    const risky = /pano(yu|nun)? (aç|sök)|kapağını aç|gaz (borusunu|hattını) (sök|aç)|kabloyu (kes|soy)|pürmüz tut/i;
    for (const playbook of homePlaybooks) {
      expect(playbook.steps.length, playbook.id).toBeGreaterThan(0);
      expect(playbook.steps.length, playbook.id).toBeLessThanOrEqual(5);
      expect(playbook.steps.join(" "), playbook.id).not.toMatch(risky);
      expect(parseAssistantAnalysis(buildFallbackAnalysis({ message: playbook.issue })), playbook.id).not.toBeNull();
    }
  });
});

describe("Fuwi · güncel modeller", () => {
  it("OpenAI varsayılanı kapanmayan güncel küçük model; düşünen modelde çaba ve pay ayarlanır", () => {
    expect(DEFAULT_AI_MODELS.openai).toBe("gpt-6-luna");
    expect(openAiReasoningEffort("gpt-6-luna")).toBe("low");
    expect(openAiReasoningEffort("gpt-4.1-mini")).toBeNull();
    expect(openAiOutputBudget("gpt-6-luna", 1200)).toBeGreaterThan(1200);
    const request = { instructions: "s", maxOutputTokens: 1200, schema: {}, schemaDescription: "d", schemaName: "n", userText: "u" };
    expect(buildOpenAiPayload({ apiKey: "k", model: "gpt-6-luna", provider: "openai" }, request)).toMatchObject({ reasoning: { effort: "low" } });
    expect(buildOpenAiPayload({ apiKey: "k", model: "gpt-4.1-mini", provider: "openai" }, request)).not.toHaveProperty("reasoning");
  });
});
