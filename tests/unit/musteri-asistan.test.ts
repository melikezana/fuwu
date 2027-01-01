import { describe, expect, it } from "vitest";
import { answerCustomerQuestion, customerExamples, detectCustomerQuestion, type AskOrder } from "@/lib/fuwi/customer-assistant";

// 1 Ocak 2027 Cuma 10:00 İstanbul.
const now = Date.parse("2027-01-01T07:00:00Z");
const order = (id: string, startsAt: string, patch: Partial<AskOrder> = {}): AskOrder => ({ id, service_name: "Musluk montajı", provider_name: "Ahmet Usta", starts_at: startsAt, status: "CONFIRMED", total_minor: 75000, ...patch });
const ask = (text: string, orders: AskOrder[] = []) => answerCustomerQuestion(detectCustomerQuestion(text), { now, orders });

describe("müşteri asistanı: niyet", () => {
  it("müşterinin kendi cümlelerini doğru araca götürür", () => {
    const cases: [string, string][] = [
      ["Ustam ne zaman gelir?", "when"], ["randevum kaçta", "when"], ["usta yolda mı", "when"],
      ["Siparişim ne durumda?", "status"], ["siparişim nerede", "status"],
      ["Ne kadar ödeyeceğim?", "price"], ["ücret ne", "price"], ["kaç lira tutar", "price"],
      ["Saati değiştirmek istiyorum", "change"], ["randevuyu iptal et", "change"], ["yarına ertele", "change"],
      ["usta gelmedi", "problem"], ["şikayetim var", "problem"], ["işten memnun değilim", "problem"],
      ["musluk damlatıyor usta lazım", "find"], ["temizlik için usta bul", "find"],
      ["hava nasıl", "unknown"], ["", "unknown"],
    ];
    for (const [text, tool] of cases) expect(detectCustomerQuestion(text).tool, text).toBe(tool);
  });
  it("örnek cümlelerin hepsi bir araca gider", () => {
    for (const example of customerExamples) expect(detectCustomerQuestion(example).tool, example).not.toBe("unknown");
  });
  it("iki asistan ayrıdır: müşteri tarafında kazanç, izin ya da takvim aracı yoktur", () => {
    for (const text of ["Bu ay ne kadar kazandım?", "Cuma izinliyim", "Yarın hangi saatlerde boşum?", "Bugün kaç işim var?"]) {
      expect(["when", "status", "price", "change", "problem", "find", "unknown"]).toContain(detectCustomerQuestion(text).tool);
      expect(ask(text).draft, text).toBeUndefined();
    }
  });
});

describe("müşteri asistanı: cevap yalnızca kayıttan", () => {
  it("sipariş yoksa randevu, tutar ya da durum uydurmaz", () => {
    for (const text of ["Ustam ne zaman gelir?", "Siparişim ne durumda?", "Ne kadar ödeyeceğim?", "randevuyu iptal et"]) {
      const answer = ask(text);
      expect(answer.text, text).toBe("Süren siparişin yok.");
      expect(answer.items).toEqual([]);
      expect(answer.text).not.toMatch(/\d/);
    }
  });
  it("yaklaşan randevuyu İstanbul saatiyle, bugün/yarın diye söyler", () => {
    expect(ask("ne zaman gelir", [order("a", "2027-01-01T11:00:00Z")]).text).toBe("Ahmet Usta bugün 14:00 gelecek (Musluk montajı).");
    expect(ask("ne zaman gelir", [order("a", "2027-01-01T22:30:00Z")]).text).toContain("yarın 01:30");
    expect(ask("ne zaman gelir", [order("a", "2027-01-05T06:00:00Z")]).text).toContain("5 Ocak Salı 09:00");
  });
  it("usta yoldaysa saat uydurmaz, canlı takibe yönlendirir", () => {
    const answer = ask("ustam ne zaman gelir", [order("a", "2027-01-01T08:00:00Z", { status: "PROVIDER_ON_THE_WAY" }), order("b", "2027-01-02T08:00:00Z")]);
    expect(answer.text).toBe("Ahmet Usta yolda.");
    expect(answer.link).toEqual({ href: "/order-tracking/a", label: "Canlı takip" });
  });
  it("saati geçmiş onaylı siparişi 'gelecek' diye söylemez", () => {
    const answer = ask("ne zaman gelir", [order("eski", "2026-12-31T08:00:00Z")]);
    expect(answer.text).toBe("Yaklaşan randevun yok.");
    expect(answer.items).toHaveLength(1);
  });
  it("tutarı kayıttan yazar; sıfır ya da bozuk tutarı göstermez", () => {
    const answer = ask("ne kadar ödeyeceğim", [order("a", "2027-01-02T08:00:00Z"), order("b", "2027-01-03T08:00:00Z", { total_minor: 0 }), order("c", "2027-01-03T09:00:00Z", { total_minor: Number.NaN })]);
    expect(answer.items).toHaveLength(1);
    expect(answer.items[0].text).toContain("750");
    expect(answer.text).toContain("onaylamadan");
  });
  it("iptal ve saat değişikliğini kendisi yapmaz, sipariş ekranına yönlendirir", () => {
    const one = ask("randevuyu iptal et", [order("a", "2027-01-02T08:00:00Z")]);
    expect(one.link?.href).toBe("/orders/a");
    expect(one.draft).toBeUndefined();
    const many = ask("saati değiştir", [order("a", "2027-01-02T08:00:00Z"), order("b", "2027-01-03T08:00:00Z")]);
    expect(many.items.map(item => item.href)).toEqual(["/orders/a", "/orders/b"]);
  });
  it("sorunda önce ustaya, sonra FUWU desteğine yönlendirir", () => {
    expect(ask("usta gelmedi", [order("a", "2027-01-01T05:00:00Z")]).link?.href).toBe("/orders/a#order-chat");
    expect(ask("şikayetim var").link?.href).toBe("/account?view=history");
  });
  it("kısa kalır: cevap metni 90 karakteri, liste 8 satırı geçmez", () => {
    const many = Array.from({ length: 12 }, (_, index) => order(`o${index}`, `2027-01-${String(index + 2).padStart(2, "0")}T08:00:00Z`));
    for (const text of [...customerExamples, "usta gelmedi", "usta bul"]) {
      const answer = ask(text, many);
      expect(answer.text.length, text).toBeLessThanOrEqual(90);
      expect(answer.items.length).toBeLessThanOrEqual(8);
    }
  });
  it("usta ya da hizmet adındaki uzun metni kırpar", () => {
    const answer = ask("ne zaman gelir", [order("a", "2027-01-01T11:00:00Z", { provider_name: "A".repeat(200), service_name: "B".repeat(200) })]);
    expect(answer.text.length).toBeLessThan(140);
  });
});
