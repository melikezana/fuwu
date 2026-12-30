import { describe, expect, it } from "vitest";
import { assignmentEligibility, HAZARDOUS_CATEGORIES, roleLabels } from "@/services/trust/team";

/**
 * "Çırak statüsünü otomatik yetişkin kabul etme; yetkinliği olmayan çırak riskli işe atanamaz" (30 Aralık komutu §1).
 * Saf kural: 18+ beyanı → cihaz → yetkinlik (tehlikeli iş herkes için; çırak/yardımcı her kategoride).
 */
const base = { role: "usta" as const, adultAttested: true, qualifiedCategories: [] as string[], devices: 1 };

describe("ekip üyesi tek başına işe gidebilir mi?", () => {
  it("18 yaş beyanı olmayan hiç kimse gidemez (rol ve yetkinlikten bağımsız)", () => {
    expect(assignmentEligibility({ ...base, adultAttested: false, qualifiedCategories: ["temizlik"] }, "temizlik").code).toBe("adult_required");
    expect(assignmentEligibility({ ...base, role: "cirak", adultAttested: false }, null).code).toBe("adult_required");
  });

  it("Face ID cihazı kayıtlı olmayan gidemez", () => {
    expect(assignmentEligibility({ ...base, devices: 0 }, "temizlik").code).toBe("face_not_registered");
  });

  it("tehlikeli kategoride (elektrik, tesisat/gaz, klima-beyaz eşya) usta rolü bile yetkinlik ister", () => {
    for (const slug of HAZARDOUS_CATEGORIES) {
      expect(assignmentEligibility(base, slug).code, slug).toBe("qualification_required");
      expect(assignmentEligibility({ ...base, qualifiedCategories: [slug] }, slug).eligible, slug).toBe(true);
    }
    expect(HAZARDOUS_CATEGORIES.has("elektrik-hizmeti") && HAZARDOUS_CATEGORIES.has("tesisat")).toBe(true);
  });

  it("çırak ve yardımcı yalnızca yetkin işaretli kategoride tek başına gider; usta tehlikesiz işe gidebilir", () => {
    expect(assignmentEligibility({ ...base, role: "cirak" }, "temizlik").code).toBe("qualification_required");
    expect(assignmentEligibility({ ...base, role: "yardimci" }, "boya-badana").code).toBe("qualification_required");
    expect(assignmentEligibility({ ...base, role: "cirak", qualifiedCategories: ["temizlik"] }, "temizlik").eligible).toBe(true);
    expect(assignmentEligibility({ ...base, role: "cirak", qualifiedCategories: ["temizlik"] }, "elektrik-hizmeti").code).toBe("qualification_required");
    expect(assignmentEligibility(base, "temizlik").eligible).toBe(true);
    expect(assignmentEligibility(base, null).eligible).toBe(true);
  });

  it("gerekçe metinleri müşteriye değil ustaya yöneliktir ve rolü adıyla söyler", () => {
    const result = assignmentEligibility({ ...base, role: "cirak" }, "temizlik");
    expect(result.reason).toContain(roleLabels.cirak);
    expect(result.reason).not.toMatch(/TL|fiyat/);
  });
});
