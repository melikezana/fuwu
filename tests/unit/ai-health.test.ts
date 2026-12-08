import { afterEach, describe, expect, it } from "vitest";
import { aiHealthDetail, describeAiFailure, resetAiHealthMemory, shouldRecordAiHealth } from "@/lib/ai/health";
import { AiGatewayError, readProviderErrorType } from "@/lib/ai/model-gateway";

afterEach(() => resetAiHealthMemory());

describe("yapay zekâ sağlık kaydı", () => {
  it("hata nedenini sırsız ve kısa olarak sınıflar", () => {
    expect(describeAiFailure(new AiGatewayError("ai-request-failed", { httpStatus: 401 })).reason).toBe("auth");
    expect(describeAiFailure(new AiGatewayError("ai-request-failed", { httpStatus: 400, errorType: "credit_balance_too_low" })).reason).toBe("credit");
    expect(describeAiFailure(new AiGatewayError("ai-request-failed", { httpStatus: 429, errorType: "insufficient_quota" })).reason).toBe("credit");
    expect(describeAiFailure(new AiGatewayError("ai-request-failed", { httpStatus: 429, errorType: "rate_limit_error" })).reason).toBe("rate");
    expect(describeAiFailure(new AiGatewayError("ai-request-failed", { httpStatus: 404, errorType: "not_found_error" })).reason).toBe("model");
    expect(describeAiFailure(new AiGatewayError("ai-request-failed", { httpStatus: 529, errorType: "overloaded_error" })).reason).toBe("provider_down");
    expect(describeAiFailure(new AiGatewayError("ai-network-error")).reason).toBe("network");
    expect(describeAiFailure(new AiGatewayError("ai-output-invalid")).reason).toBe("output");
    // Doğrudan OpenAI çağrısının hata biçimi (status/type/code alanları).
    expect(describeAiFailure(Object.assign(new Error("You exceeded your current quota, please check your plan and billing details."), { httpStatus: 429, code: "insufficient_quota", type: "insufficient_quota" })).reason).toBe("credit");
  });

  it("kayda anahtar ya da ham mesaj yazmaz", () => {
    const detail = aiHealthDetail("claude-haiku-5-5", Object.assign(new Error("Incorrect API key provided: sk-abc123"), { httpStatus: 401 }));
    expect(detail).toContain("claude-haiku-5-5");
    expect(detail).not.toContain("sk-abc123");
    expect(aiHealthDetail("bad model <x>", null)).toBe("model gerçek isteğe yanıt verdi.");
    expect(detail.length).toBeLessThanOrEqual(480);
  });

  it("aynı sonucu her istekte değil, değişince ya da 5 dakikada bir yazar", () => {
    const now = 1_000_000;
    expect(shouldRecordAiHealth("anthropic", true, now)).toBe(true);
    expect(shouldRecordAiHealth("anthropic", true, now + 60_000)).toBe(false);
    expect(shouldRecordAiHealth("anthropic", false, now + 61_000)).toBe(true);
    expect(shouldRecordAiHealth("openai", false, now + 61_000)).toBe(true);
    expect(shouldRecordAiHealth("anthropic", false, now + 61_000 + 5 * 60_000)).toBe(true);
  });

  it("sağlayıcının hata türünü okur, mesajı taşımaz", async () => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 400 });
    expect(await readProviderErrorType(json({ type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } }))).toBe("credit_balance_too_low");
    expect(await readProviderErrorType(json({ error: { type: "invalid_request_error", code: "insufficient_quota", message: "x" } }))).toBe("insufficient_quota");
    expect(await readProviderErrorType(json({ error: { type: "authentication_error", message: "invalid x-api-key" } }))).toBe("authentication_error");
    expect(await readProviderErrorType(json({ error: { type: "bad type with spaces <script>" } }))).toBeNull();
    expect(await readProviderErrorType(new Response("not json", { status: 500 }))).toBeNull();
  });
});
