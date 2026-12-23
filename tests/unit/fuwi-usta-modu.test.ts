import { describe, expect, it } from "vitest";
import { matchSmallJob, smallJobAnalysis } from "@/lib/ai/small-jobs";
import { latestMatchPreference, parseMatchPreference, parseMaxPrice } from "@/lib/ai/match-preference";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { buildFallbackAnalysis, detectOutOfScope } from "@/lib/ai/fallback-analysis";
import { rankMatches } from "@/lib/ai/assistant-match";
import { ruleDecision } from "@/lib/ai/eval/pipeline";
import type { CatalogService, PublicOffer } from "@/lib/commerce/types";

describe("küçük iş katmanı", () => {
  it("ampul, kireç, kombi basıncı küçük iştir: usta zorunlu değil, yol açık", () => {
    for (const text of ["ampul değiştirmek istiyorum", "duş başlığı kireçlenmiş", "kombi su basıncı düşük", "petekte hava var üstü soğuk", "kapı gıcırdıyor"]) {
      const job = matchSmallJob(text);
      expect(job, text).not.toBeNull();
      const analysis = smallJobAnalysis(job!);
      expect(analysis.professionalNeeded).toBe(false);
      expect(analysis.providerSearchRecommended).toBe(true);
      expect(analysis.riskLevel).toBe("LOW");
      expect(analysis.safeFirstSteps.length).toBeGreaterThan(0);
    }
  });
  it("riskli belirti varsa küçük iş sayılmaz", () => {
    expect(matchSmallJob("ampul değiştirdim kıvılcım çıktı")).toBeNull();
    expect(matchSmallJob("kombi basıncı düşük ve gaz kokusu var")).toBeNull();
    expect(matchSmallJob("lavabo tıkandı pompa denedim açılmadı")).toBeNull();
    expect(matchSmallJob("kapıda kaldım anahtar içeride")).toBeNull();
  });
  it("kural tabanlı analiz küçük işi kullanır, büyük işi ustaya yönlendirir", () => {
    const small = buildFallbackAnalysis({ message: "ampul değiştirmek istiyorum" });
    expect(small.professionalNeeded).toBe(false);
    expect(small.category).toBe("electric");
    const big = buildFallbackAnalysis({ message: "sigorta sürekli atıyor" });
    expect(big.professionalNeeded).toBe(true);
    expect(ruleDecision("sigorta sürekli atıyor").riskLevel).toBe("HIGH");
    expect(ruleDecision("prizden kıvılcım çıktı").branch).toBe("emergency");
    expect(ruleDecision("ampul değiştirmek istiyorum").knowledgeRefs[0]).toBe("small:bulb");
  });
});

describe("usta bul niyeti ve tercihler", () => {
  it("'usta bul' iş sormadan ustaya gitmez, ne iş olduğunu sorar", () => {
    for (const text of ["usta bul", "bana usta bul", "usta lazım", "Usta arıyorum"]) {
      expect(detectAssistantIntent(text)?.action.type, text).toBe("find_provider");
    }
    expect(detectAssistantIntent("Avize montajı için usta arıyorum")).toBeNull();
    expect(detectAssistantIntent("usta olmak istiyorum")?.action.type).toBe("provider_application");
  });
  it("tercihleri okur", () => {
    expect(parseMatchPreference("ucuz olsun").priority).toBe("price");
    expect(parseMatchPreference("en iyi puanlı usta gelsin").priority).toBe("rating");
    expect(parseMatchPreference("en yakın usta").priority).toBe("distance");
    expect(parseMatchPreference("hemen gelsin").priority).toBe("soon");
    expect(parseMaxPrice("bütçem 1500 lira")).toBe(150000);
    expect(parseMaxPrice("en fazla 2.000 TL")).toBe(200000);
    expect(parseMaxPrice("2+1 ev")).toBeNull();
    expect(parseMaxPrice("saat 17:00")).toBeNull();
    expect(latestMatchPreference(["ucuz olsun", "bütçem 1500", "en iyi puanlı"])).toEqual({ priority: "rating", maxPriceMinor: 150000 });
  });
  it("sıralama tercihe göre kayar; bütçe üstü işaretlenir", () => {
    const service = { id: "s1", slug: "musluk", name: "Musluk", category_id: "c1", is_active: true } as unknown as CatalogService;
    const offer = (id: string, priceMinor: number, rating: number, starts: string): PublicOffer => ({ id, provider_id: `p-${id}`, provider_name: `Usta ${id}`, profile_image_url: null, service_id: "s1", variant_id: null, variant_name: null, price_minor: priceMinor, customer_price_minor: null, duration_minutes: 60, rating, review_count: 10, district_ids: ["d1"], slot: null } as unknown as PublicOffer & { slot: null });
    const now = Date.parse("2026-12-23T08:00:00Z");
    const candidates = [
      { offer: offer("a", 90000, 4.9, "2026-12-23T12:00:00Z"), service, slot: { starts_at: "2026-12-23T12:00:00Z", ends_at: "2026-12-23T13:00:00Z" } },
      { offer: offer("b", 60000, 4.2, "2026-12-24T12:00:00Z"), service, slot: { starts_at: "2026-12-24T12:00:00Z", ends_at: "2026-12-24T13:00:00Z" } },
    ];
    expect(rankMatches(candidates, "d1", now, 3)[0].providerName).toBe("Usta a");
    expect(rankMatches(candidates, "d1", now, 3, undefined, { priority: "price", maxPriceMinor: null })[0].providerName).toBe("Usta b");
    const budget = rankMatches(candidates, "d1", now, 3, undefined, { priority: null, maxPriceMinor: 70000 });
    expect(budget[0].providerName).toBe("Usta b");
    expect(budget[0].overBudget).toBe(false);
    const tight = rankMatches(candidates, "d1", now, 3, undefined, { priority: null, maxPriceMinor: 10000 });
    expect(tight.every(match => match.overBudget)).toBe(true);
    // Yeniden rezervasyon: daha önce çalışılan usta öne çıkar ve gerekçe yazılır.
    const again = rankMatches(candidates, "d1", now, 3, undefined, undefined, ["p-b"]);
    expect(again[0].providerName).toBe("Usta b");
    expect(again[0].reasons).toContain("Daha önce çalıştığın usta");
  });
});

describe("kapsam boşlukları", () => {
  it("bilişim ve bina ortak alanı kapsam dışı; nakliye ve cam kapsam içi", () => {
    expect(detectOutOfScope("wifi çekmiyor")).toBe("software");
    expect(detectOutOfScope("bilgisayarım açılmıyor")).toBe("software");
    expect(detectOutOfScope("asansör bozuk")).toBe("building");
    expect(buildFallbackAnalysis({ message: "evi taşıyacağım" }).category).toBe("moving");
    expect(buildFallbackAnalysis({ message: "pencere camı kırıldı" }).category).toBe("renovation");
    expect(ruleDecision("ustaya ne kadar bahşiş vereyim").branch).toBe("platform");
  });
});

describe("usta için Fuwi notu", () => {
  it("hizmet adı ve kapsamdan bilgi tabanı kaydını bulur; belirsizse null", async () => {
    const { buildProviderBrief } = await import("@/lib/ai/provider-brief");
    const brief = buildProviderBrief({ serviceName: "Gider ve tıkanıklık açma", scope: "Mutfak lavabosu tıkandı, su geç gidiyor" });
    expect(brief).not.toBeNull();
    expect(brief!.likelyCauses.length).toBeGreaterThan(0);
    expect(brief!.priceFactors.length).toBeGreaterThan(0);
    expect(brief!.plainForCustomer).toMatch(/onayını alırım/);
    expect(buildProviderBrief({ serviceName: "Genel hizmet", scope: "ayrıntı yok" })).toBeNull();
  });
});
