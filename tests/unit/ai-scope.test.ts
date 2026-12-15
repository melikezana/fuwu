import { describe, expect, it } from "vitest";
import { detectOutOfScope, outOfScopeAnalysis } from "@/lib/ai/scope";
import { buildFallbackAnalysis } from "@/lib/ai/fallback-analysis";
import { answerPlatformQuestion } from "@/lib/ai/fuwu-knowledge";

describe("Fuwi kapsam dışı istekler", () => {
  it("ev dışı konuları yakalar", () => {
    expect(detectOutOfScope("arabamın motoru ses yapıyor tamirci lazım")).toBe("vehicle");
    expect(detectOutOfScope("köpeğimi gezdirecek biri lazım")).toBe("pet");
    expect(detectOutOfScope("pizza sipariş etmek istiyorum")).toBe("food");
    expect(detectOutOfScope("ödevimi yapar mısın")).toBe("study");
    expect(detectOutOfScope("başım ağrıyor doktor lazım")).toBe("health");
    expect(detectOutOfScope("avukat lazım dava açacağım")).toBe("legal");
    expect(detectOutOfScope("telefonum kırıldı ekran değişimi")).toBe("device");
    expect(detectOutOfScope("I need a mechanic for my car")).toBe("vehicle");
    expect(detectOutOfScope("мне нужен ветеринар для собаки")).toBe("pet");
    expect(detectOutOfScope("سيارتي معطلة احتاج ميكانيكي")).toBe("vehicle");
  });

  it("ev hizmeti ve acil durumlarda devreye girmez", () => {
    expect(detectOutOfScope("klima motoru ses yapıyor")).toBeNull();
    expect(detectOutOfScope("petek ısınmıyor")).toBeNull();
    expect(detectOutOfScope("böcek ilaçlama lazım")).toBeNull();
    expect(detectOutOfScope("otomatik sigorta atıyor")).toBeNull();
    expect(detectOutOfScope("masaj koltuğu montajı")).toBeNull();
    expect(detectOutOfScope("gaz kokusu var arabada bile hissediyorum")).toBeNull();
    expect(detectOutOfScope("tatilde evi temizletmek istiyorum")).toBeNull();
    expect(detectOutOfScope("")).toBeNull();
  });

  it("kapsam dışı yanıt usta aramaz, soru sormaz ve dile uyar", () => {
    const tr = outOfScopeAnalysis("vehicle", "tr");
    expect(tr.category).toBe("unknown");
    expect(tr.providerSearchRecommended).toBe(false);
    expect(tr.professionalNeeded).toBe(false);
    expect(tr.followUpQuestions).toEqual([]);
    expect(tr.summary).toContain("araç tamiri");
    expect(tr.summary).toContain("tesisat");
    expect(outOfScopeAnalysis("pet", "en").summary).toContain("pet care");
    expect(outOfScopeAnalysis("food", "ru").summary).toContain("доставка еды");
    expect(outOfScopeAnalysis("legal", "ar").summary).toContain("المسائل القانونية");
  });

  it("anlaşılmayan mesajda yedek yanıt 'evin hangi bölümünde' diye sormaz, neye baktığını söyler", () => {
    const analysis = buildFallbackAnalysis({ message: "hmm bilmiyorum" });
    expect(analysis.category).toBe("unknown");
    expect(analysis.summary).toContain("Evde ne lazım");
    expect(analysis.followUpQuestions[0]).not.toContain("hangi bölümünde");
    expect(analysis.followUpQuestions[0]).toContain("Tesisat");
  });

  it("'neler yapabilirsin' sorusuna hizmet listesiyle cevap verir", () => {
    const answer = answerPlatformQuestion("neler yapabilirsin?");
    expect(answer?.analysis.likelyIssue).toBe("Hangi işlere bakıyoruz");
    expect(answer?.analysis.summary).toContain("tesisat");
    expect(answerPlatformQuestion("hangi hizmetler var")?.analysis.likelyIssue).toBe("Hangi işlere bakıyoruz");
  });
});
