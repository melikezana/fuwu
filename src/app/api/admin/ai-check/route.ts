import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { describeAiFailure, recordAiOutcome } from "@/lib/ai/health";
import { AiGatewayError, requestStructuredJson, resolveAiProviders } from "@/lib/ai/model-gateway";
import { getAdminAccess } from "@/services/admin";
import { getServerAuthContext } from "@/services/auth/server";

export const dynamic = "force-dynamic";

// Yönetici için canlı yapay zekâ denemesi: her tanımlı sağlayıcıya küçük bir istek gönderir, yalnızca sonucu döner.
// Anahtar, istek içeriği ya da sağlayıcının hata metni hiçbir zaman dönmez. Sonuç Sistem sağlığı paneline de yazılır.
async function handlePOST(request: NextRequest) {
  const access = await getAdminAccess();
  if (!access.ok) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { user } = await getServerAuthContext();
  const limited = await commerceRateLimit(request, "admin.ai-check", 6, 10 * 60_000, user?.id);
  if (limited) return limited;
  const providers = resolveAiProviders();
  const results = [];
  for (const config of providers) {
    const started = Date.now();
    try {
      const result = await requestStructuredJson({ feature: "admin-check",
        schemaName: "saglik_kontrolu",
        schemaDescription: "Bağlantı denemesi",
        instructions: "Yalnızca ok alanını true olarak döndür.",
        userText: "Bağlantı denemesi.",
        maxOutputTokens: 50,
        timeoutMs: 12_000,
        schema: { type: "object", additionalProperties: false, required: ["ok"], properties: { ok: { type: "boolean" } } },
      }, { providers: [config], recordHealth: false, budget: false });
      recordAiOutcome(config.provider, config.model, null, { force: true });
      results.push({ provider: config.provider, model: config.model, ok: (result.json as { ok?: unknown })?.ok === true, ms: Date.now() - started });
    } catch (error) {
      const gateway = error instanceof AiGatewayError ? error : null;
      const failure = describeAiFailure(error);
      recordAiOutcome(config.provider, config.model, error, { force: true });
      results.push({ provider: config.provider, model: config.model, ok: false, code: gateway?.code ?? "ai-request-failed", httpStatus: gateway?.httpStatus ?? null, reason: failure.reason, hint: failure.detail, ms: Date.now() - started });
    }
  }
  return NextResponse.json({ configured: providers.length > 0, results });
}

export const POST = withCommerceApi(handlePOST);
