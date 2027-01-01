import { describe, expect, it } from "vitest";
import { detectCategory } from "@/lib/ai/fallback-analysis";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { fuwuKnowledgePrompt, KNOWLEDGE_MAX_FACTS } from "@/lib/ai/fuwu-knowledge";
import { fuwuAssistantSystemPrompt } from "@/lib/ai/assistant-prompt";
import { FUWI_TEXT } from "@/lib/fuwi/i18n";

const ctx = { sms: true, commission: 10, customerFee: 5 };

describe("Fuwi: iki dokunuşta usta", () => {
  it("'usta bul' işi söylemeyen istektir; iş seçenekleri gösterilir", () => {
    for (const text of ["bana usta bul", "usta lazım", "usta arıyorum"]) expect(detectAssistantIntent(text)?.action.type, text).toBe("find_provider");
  });
  it("her dilde aynı altı iş seçeneği var ve etiketler kısa", () => {
    for (const locale of ["tr", "en", "ar", "ru"] as const) {
      expect(FUWI_TEXT[locale].jobs, locale).toHaveLength(6);
      expect(FUWI_TEXT[locale].jobAsk.length, locale).toBeLessThanOrEqual(24);
      for (const job of FUWI_TEXT[locale].jobs) expect(job.label.length, `${locale}:${job.label}`).toBeLessThanOrEqual(20);
    }
  });
  it("Türkçe seçenek doğru kategoriye gider ve yeniden 'ne iş var' sorusuna düşmez", () => {
    const expected = ["plumbing", "electric", "cleaning", "white_goods", "painting", "furniture"];
    FUWI_TEXT.tr.jobs.forEach((job, index) => {
      expect(detectCategory(job.message), job.label).toBe(expected[index]);
      expect(detectAssistantIntent(job.message), job.label).toBeNull();
    });
  });
  it("diğer dillerde seçenek 'usta bul' döngüsüne girmez", () => {
    for (const locale of ["en", "ar", "ru"] as const) for (const job of FUWI_TEXT[locale].jobs) expect(detectAssistantIntent(job.message)?.action.type, `${locale}:${job.label}`).not.toBe("find_provider");
  });
});

describe("Fuwi: modele giden bilgi mesaja göre seçilir", () => {
  const full = fuwuKnowledgePrompt(false, ctx);
  it("arıza mesajında yalnızca o kategorinin uzman notları gider", () => {
    const slim = fuwuKnowledgePrompt(false, ctx, "musluk damlatıyor");
    expect(slim.length).toBeLessThan(full.length / 3);
    expect(slim).toContain("[plumbing]");
    expect(slim).not.toContain("[electric]");
    expect(slim).not.toContain("[cleaning]");
    expect(slim).toContain("KATEGORİ REHBERİ");
    expect(slim).toContain("uydurma");
  });
  it("kategori belli değilse uzman notu eklenmez; çekirdek kurallar her zaman gider", () => {
    const slim = fuwuKnowledgePrompt(false, ctx, "bir şey soracaktım");
    expect(slim).not.toContain("UZMAN NOTLARI");
    expect(slim).toContain("sabit fiyatlı");
    expect(slim).toContain("iptal ücretsiz");
    expect(slim).toContain("müşteri onaylarsa");
  });
  it("platform sorusunda en fazla üç ilgili kural gider", () => {
    const slim = fuwuKnowledgePrompt(false, ctx, "ödeme nasıl yapılıyor, iptal edebilir miyim, kapı kodu nedir, face id ne, komisyon kaç");
    const rules = slim.split("İLGİLİ FUWU KURALLARI")[1]?.split("\n").filter(line => line.startsWith("- ")) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.length).toBeLessThanOrEqual(KNOWLEDGE_MAX_FACTS);
  });
  it("toplam talimat yaklaşık yarıya iner (ölçüm: tam metin ~18,8 bin karakter)", () => {
    const before = fuwuAssistantSystemPrompt.length + full.length;
    for (const message of ["musluk damlatıyor", "sigorta atıyor", "kombi sıcak su vermiyor", "2+1 ev temizliği", "bana usta bul"]) {
      const after = fuwuAssistantSystemPrompt.length + fuwuKnowledgePrompt(false, ctx, message).length;
      expect(after, message).toBeLessThan(before * 0.55);
    }
  });
  it("mesaj verilmezse tam metin korunur", () => {
    expect(full).toMatch(/VİZYONU/);
    expect(full).toContain("[electric]");
  });
});

describe("özel nitelikli veri süzgeci: gündelik sözcükleri köken sanmaz", () => {
  it("'lazım' ve 'kurdum' maskelenmez; kullanıcıya yanlış KVKK notu çıkmaz", async () => {
    const { redactSpecialCategories } = await import("@/lib/ai/guardrails");
    for (const text of [...FUWI_TEXT.tr.jobs.map(job => job.message), ...FUWI_TEXT.tr.quick.map(item => item.message), "usta lazım", "Acil tesisatçı lazım", "dolabı kurdum ama kapağı oturmuyor", "çamaşır makinesini yeni kurduk, su almıyor"]) {
      const result = redactSpecialCategories(text);
      expect(result.redacted, text).toBe(false);
      expect(result.text, text).toBe(text);
    }
  });
  it("açık köken beyanı yine maskelenir", async () => {
    const { redactSpecialCategories } = await import("@/lib/ai/guardrails");
    for (const text of ["ben Lazım, musluk damlatıyor", "biz Kürdüz, ev temizliği istiyoruz", "Laz kökenliyim", "ben Kürdüm"]) expect(redactSpecialCategories(text).redacted, text).toBe(true);
  });
  it("usta yok ve gizlilik notu metinleri kısa", () => {
    for (const locale of ["tr", "en", "ar", "ru"] as const) {
      expect(FUWI_TEXT[locale].noProvider("Ataşehir").length, locale).toBeLessThanOrEqual(60);
      expect(FUWI_TEXT[locale].specialDataNote.length, locale).toBeLessThanOrEqual(90);
      expect(FUWI_TEXT[locale].askUsText.length, locale).toBeLessThanOrEqual(50);
    }
  });
});
