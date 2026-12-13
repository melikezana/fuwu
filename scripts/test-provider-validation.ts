import { validateProviderApplicationInput } from "../src/lib/validations/providerSchemas";
import { PROVIDER_APPLICATION_NOTICE_VERSION } from "../src/lib/legal/notices";

const result = validateProviderApplicationInput({
  availability: "Tam zamanlı",
  categoryId: "11111111-1111-4111-8111-111111111111",
  districtId: "22222222-2222-4222-8222-222222222222",
  experienceYears: "5",
  fullName: "Opsiyonel Belgesiz Usta",
  hasEquipment: "true",
  introduction:
    "Bu başvuru doğrulama belgesi olmadan gönderilebilen geçerli bir test kaydıdır.",
  phone: "+905551112233",
  portfolioUrl: "",
  // KVKK: aydınlatma metninin okunduğu beyanı olmadan başvuru alınmaz (Kasım 2026'dan beri zorunlu).
  privacyNoticeVersion: PROVIDER_APPLICATION_NOTICE_VERSION,
});

if (!result.ok) {
  throw new Error(`Optional document validation failed: ${result.message}`);
}

if (
  result.data.verificationDocumentPath ||
  result.data.verificationDocumentUrl
) {
  throw new Error("Optional document fields should remain empty.");
}

console.log("Provider application optional document validation passed.");

const withoutNotice = validateProviderApplicationInput({ availability: "Tam zamanlı", categoryId: "11111111-1111-4111-8111-111111111111", districtId: "22222222-2222-4222-8222-222222222222", experienceYears: "5", fullName: "Opsiyonel Belgesiz Usta", hasEquipment: "true", introduction: "Bu başvuru doğrulama belgesi olmadan gönderilebilen geçerli bir test kaydıdır.", phone: "+905551112233", portfolioUrl: "" });
if (withoutNotice.ok) {
  throw new Error("Application without the privacy notice acknowledgement must be rejected.");
}
console.log("Provider application without privacy notice is rejected.");
