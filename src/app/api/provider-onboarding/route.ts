import { NextRequest, NextResponse } from "next/server";
import { getUstaState } from "@/app/fuwi/actions";
import { attachPartnerDocument } from "@/app/provider-dashboard/profile/partner-actions";
import { assertSameOrigin, boundRequestBody, RequestBoundaryError } from "@/lib/security/requestBoundary";

/**
 * Mobil uygulamanın usta başvuru sohbeti için: başvuru durumu (belgeler, onay, Face ID) ve belge yükleme.
 * Sitedeki Fuwi ile aynı servisleri kullanır; uygulama oturumu "Authorization: Bearer" ile gelir.
 */
const noStore = { "Cache-Control": "private, no-store" };
const MAX_DOCUMENT_BODY = 6 * 1024 * 1024;

export async function GET() {
  try {
    const state = await getUstaState();
    if (!state.signedIn) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });
    return NextResponse.json(state, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "service_unavailable" }, { status: 503, headers: noStore });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await boundRequestBody(request, MAX_DOCUMENT_BODY);
    const form = await new Request(request.url, { method: "POST", headers: request.headers, body }).formData().catch(() => null);
    if (!form) return NextResponse.json({ ok: false, message: "Belge okunamadı. Fotoğrafı yeniden seç." }, { status: 400, headers: noStore });
    const result = await attachPartnerDocument({ ok: false, message: "" }, form);
    return NextResponse.json(result, { status: result.ok ? 200 : 400, headers: noStore });
  } catch (error) {
    if (error instanceof RequestBoundaryError) {
      const message = error.status === 413 ? "Belge en fazla 5 MB olabilir." : "Bu istek kabul edilmedi.";
      return NextResponse.json({ ok: false, message }, { status: error.status, headers: noStore });
    }
    return NextResponse.json({ ok: false, message: "Belge şu an yüklenemedi. Biraz sonra tekrar dene." }, { status: 503, headers: noStore });
  }
}
