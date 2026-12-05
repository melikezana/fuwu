import { describe, expect, it } from "vitest";
import { guessDocumentType, sortDocuments } from "@/lib/trust/document-sort";

const codes = ["identity", "qualification", "authorized_service", "business", "hygiene", "payment_kyc", "criminal_record"];

describe("usta belgelerini türlerine ayırma (yalnızca dosya adından, cihazda)", () => {
  it("yaygın dosya adlarını doğru türe koyar", () => {
    expect(guessDocumentType("Kimlik-ön.jpg", codes)).toBe("identity");
    expect(guessDocumentType("nüfus cüzdanı arka.png", codes)).toBe("identity");
    expect(guessDocumentType("MYK_Belgesi.pdf", codes)).toBe("qualification");
    expect(guessDocumentType("Ustalık belgesi.pdf", codes)).toBe("qualification");
    expect(guessDocumentType("e-Devlet Adli Sicil Kaydı.pdf", codes)).toBe("criminal_record");
    expect(guessDocumentType("vergi levhası 2026.pdf", codes)).toBe("business");
    expect(guessDocumentType("ticaret sicil gazetesi.pdf", codes)).toBe("business");
  });
  it("tanınmayan ya da ustada olmayan türü null bırakır", () => {
    expect(guessDocumentType("IMG_2041.jpg", codes)).toBeNull();
    expect(guessDocumentType("hijyen belgesi.pdf", ["identity"])).toBeNull();
  });
  it("grupları ve sıralanamayanları seçim sırasıyla döndürür", () => {
    const { groups, unsorted } = sortDocuments([{ name: "kimlik-on.jpg" }, { name: "IMG_1.jpg" }, { name: "kimlik-arka.jpg" }, { name: "adli-sicil.pdf" }], codes);
    expect(groups.get("identity")?.map(file => file.name)).toEqual(["kimlik-on.jpg", "kimlik-arka.jpg"]);
    expect(groups.get("criminal_record")).toHaveLength(1);
    expect(unsorted.map(file => file.name)).toEqual(["IMG_1.jpg"]);
  });
});
