import { describe, expect, it } from "vitest";
import { detectCategory, hasEmergencySignal } from "@/lib/ai/fallback-analysis";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { localeInstruction, parseFuwiLocale } from "@/lib/ai/locale";
import { FUWI_TEXT, deviceFuwiLocale, docLabelIn, reasonIn, slotLabelIn, speechLang } from "@/lib/fuwi/i18n";

const NOW = Date.parse("2026-12-05T09:00:00+03:00");

describe("Fuwi dilleri", () => {
  it("bilinmeyen dil Türkçeye düşer", () => {
    expect(parseFuwiLocale("en-US")).toBe("en");
    expect(parseFuwiLocale("AR")).toBe("ar");
    expect(parseFuwiLocale("de")).toBe("tr");
    expect(parseFuwiLocale(null)).toBe("tr");
    expect(localeInstruction("tr")).toBe("");
    expect(localeInstruction("ru")).toContain("Rusça");
  });

  it("cihaz dilinden seçer, ses tanıma kodunu verir", () => {
    expect(deviceFuwiLocale(["de-DE", "ru-RU"])).toBe("ru");
    expect(deviceFuwiLocale(["fr-FR"])).toBe("tr");
    expect(deviceFuwiLocale(undefined)).toBe("tr");
    expect(speechLang("ar")).toBe("ar-SA");
    expect(speechLang("en")).toBe("en-US");
  });

  it("her dilde aynı metin anahtarları var", () => {
    const keys = (value: object): string[] => Object.entries(value).flatMap(([key, item]) => (item && typeof item === "object" && !Array.isArray(item) ? keys(item).map(child => `${key}.${child}`) : [key])).sort();
    for (const locale of ["en", "ar", "ru"] as const) expect(keys(FUWI_TEXT[locale])).toEqual(keys(FUWI_TEXT.tr));
  });

  it("saat etiketleri dile göre", () => {
    const today = "2026-12-05T14:00:00+03:00";
    const tomorrow = "2026-12-06T10:30:00+03:00";
    expect(slotLabelIn("tr", today, NOW)).toBe("Bugün 14:00");
    expect(slotLabelIn("en", today, NOW)).toBe("Today 14:00");
    expect(slotLabelIn("ru", tomorrow, NOW)).toBe("Завтра 10:30");
    expect(slotLabelIn("ar", tomorrow, NOW)).toBe("غدًا 10:30");
  });

  it("gerekçe ve belge adlarını çevirir, bilinmeyeni olduğu gibi bırakır", () => {
    expect(reasonIn("en", "En erken müsait")).toBe("Earliest available");
    expect(reasonIn("tr", "En erken müsait")).toBe("En erken müsait");
    expect(docLabelIn("ru", "criminal_record", "Adli sicil kaydı")).toBe("Справка о несудимости");
    expect(docLabelIn("en", "unknown_type", "Diğer")).toBe("Diğer");
  });
});

describe("Yapay zekâ yokken çok dilli kurallar", () => {
  it.each([
    ["My kitchen sink is leaking", "plumbing"],
    ["I need home cleaning", "cleaning"],
    ["I'm locked out of my flat", "locksmith"],
    ["Нужна уборка дома", "cleaning"],
    ["сломалась стиральная машина", "white_goods"],
    ["عندي مشكلة في السباكة وأحتاج فنيًا", "plumbing"],
    ["المكيف لا يعمل", "white_goods"],
    ["Tesisatta sorun var, usta lazım", "plumbing"],
  ])("%s → %s", (message, category) => {
    expect(detectCategory(message)).toBe(category);
  });

  it("acil durumu her dilde yakalar", () => {
    for (const message of ["I smell gas in the kitchen", "пахнет газом", "أشم رائحة غاز في المطبخ", "the socket is sparking", "doğalgaz kokusu var"]) expect(hasEmergencySignal(message)).toBe(true);
    for (const message of ["I need a plumber", "Нужна уборка дома", "أحتاج تنظيف المنزل", "fix my fireplace door"]) expect(hasEmergencySignal(message)).toBe(false);
  });

  it("usta başvurusu ve sipariş takibi niyetleri", () => {
    expect(detectAssistantIntent("I want to become a pro")?.action.type).toBe("provider_application");
    expect(detectAssistantIntent("أريد أن أصبح فنيًا")?.action.type).toBe("provider_application");
    expect(detectAssistantIntent("Хочу стать мастером")?.action.type).toBe("provider_application");
    expect(detectAssistantIntent("where is my order")?.action.type).toBe("orders");
    expect(detectAssistantIntent("где мой заказ")?.action.type).toBe("orders");
    expect(detectAssistantIntent("I need a plumber")).toBeNull();
    expect(detectAssistantIntent("мне нужен сантехник")).toBeNull();
  });
});
