import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { getPublicErrorMessage, handleServiceError } from "@/lib/errors";
import { PROVIDER_APPLICATION_NOTICE_VERSION } from "@/lib/legal/notices";
import { getServerAuthContext } from "@/services/auth/server";
import { submitProviderApplication } from "@/services/providers/applications";

// Mobil uygulama ve Fuwi için usta başvurusu: sitedeki formla aynı doğrulama ve servis.
async function handleGET() {
  return NextResponse.json({ noticeVersion: PROVIDER_APPLICATION_NOTICE_VERSION });
}

async function handlePOST(request: NextRequest) {
  const { user } = await getServerAuthContext();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.application", 5, 60 * 60_000, user.id);
  if (limited) return limited;
  const b = await request.json().catch(() => null);
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
  if (!b) return NextResponse.json({ error: "invalid_selection" }, { status: 400 });
  try {
    const result = await submitProviderApplication({
      fullName: text(b.fullName, 120), phone: text(b.phone, 20), categoryId: text(b.categoryId, 80), districtId: text(b.districtId, 80),
      availability: "", experienceYears: text(b.experienceYears, 8), hasEquipment: "", introduction: text(b.introduction, 1500), portfolioUrl: "",
      privacyNoticeVersion: text(b.privacyNoticeVersion, 80), profileImagePath: "", profileImageUrl: "", verificationDocumentPath: "", verificationDocumentUrl: "",
    });
    return NextResponse.json({ ok: true, applicationCode: result.applicationCode ?? null }, { status: 201 });
  } catch (error) {
    const appError = handleServiceError(error, { logContext: "Mobile provider application failed.", publicMessage: "Başvuru gönderilemedi. Lütfen tekrar dene." });
    return NextResponse.json({ error: appError.statusCode === 429 ? "rate_limit" : "invalid_selection", detail: getPublicErrorMessage(appError, "Başvuru gönderilemedi. Lütfen tekrar dene.") }, { status: appError.statusCode === 429 ? 429 : 400 });
  }
}

export const GET = withCommerceApi(handleGET);
export const POST = withCommerceApi(handlePOST);
