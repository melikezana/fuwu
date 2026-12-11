import { describe, expect, it } from "vitest";
import { paymentCopy } from "@/lib/commerce/payment-copy";

describe("ödeme anlatımı gerçek duruma göre", () => {
  it("kart kapalıyken (şirket kurulana kadar) güvence/kart vaadi yok; nakit ya da IBAN, iş bitince", () => {
    const copy = Object.values(paymentCopy(false)).join(" ");
    expect(copy).toMatch(/nakit/);
    expect(copy).toMatch(/IBAN/);
    expect(copy).not.toMatch(/iyzico|3D Secure|kartınla online|güvencesinde|onaylayana kadar ustaya geçmez/);
  });
  it("kart açılınca güvenceli online ödeme anlatılır", () => {
    const copy = paymentCopy(true);
    expect(copy.how).toMatch(/iyzico/);
    expect(copy.journey).toMatch(/onaylayana kadar ustaya geçmez/);
  });
  it("varsayılan: sunucuda kart açık değilse nakit/IBAN metni", () => {
    expect(paymentCopy().how).toBe(paymentCopy(false).how);
  });
});
