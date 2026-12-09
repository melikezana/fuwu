import { afterEach, describe, expect, it, vi } from "vitest";
import { availableProviders, suspendedFromRows, suspendedProviders } from "@/lib/ai/circuit";
import { locallySuspended, noteLocalOutcome, resetCircuitMemory } from "@/lib/ai/circuit-memory";
import { aiHealthDetail, isHardFailureDetail } from "@/lib/ai/health";
import { AiGatewayError, requestStructuredJson, resolveAiProviders } from "@/lib/ai/model-gateway";

afterEach(() => resetCircuitMemory());

const now = Date.parse("2026-12-10T10:00:00Z");
const row = (name: string, passed: boolean, error: unknown, minutesAgo: number) => ({ name, passed, detail: passed ? aiHealthDetail("m", null) : aiHealthDetail("m", error), checked_at: new Date(now - minutesAgo * 60_000).toISOString() });
const credit = new AiGatewayError("ai-request-failed", { httpStatus: 400, errorType: "credit_balance_too_low" });
const rate = new AiGatewayError("ai-request-failed", { httpStatus: 429, errorType: "rate_limit_error" });
const configs = [{ provider: "anthropic" as const, apiKey: "a", model: "m" }, { provider: "openai" as const, apiKey: "o", model: "m" }];

describe("yapay zekâ devre kesicisi", () => {
  it("yalnızca kalıcı hataları (kredi, anahtar, izin, model) atlar, geçici hataları atlamaz", () => {
    expect(isHardFailureDetail(aiHealthDetail("m", credit))).toBe(true);
    expect(isHardFailureDetail(aiHealthDetail("m", rate))).toBe(false);
    expect([...suspendedFromRows([row("ai_anthropic", false, credit, 1), row("ai_openai", false, rate, 1)], now)]).toEqual(["anthropic"]);
  });

  it("5 dakika sonra yeniden dener, başarılı kayıtta açılır", () => {
    expect(suspendedFromRows([row("ai_anthropic", false, credit, 6)], now).size).toBe(0);
    expect(suspendedFromRows([row("ai_anthropic", true, null, 1)], now).size).toBe(0);
  });

  it("kayıt okunamazsa hiçbir sağlayıcıyı kapatmaz", async () => {
    const providers = await availableProviders(configs, { now, read: async () => { throw new Error("db down"); } });
    expect(providers).toHaveLength(2);
  });

  it("bu sunucunun kendi gözlemini de kullanır ve başarıda hemen açar", async () => {
    noteLocalOutcome("openai", "credit", now);
    expect(locallySuspended("openai", now + 60_000)).toBe(true);
    expect((await suspendedProviders({ now, read: async () => [] })).has("openai")).toBe(true);
    noteLocalOutcome("openai", "rate", now);
    noteLocalOutcome("openai", null, now);
    expect(locallySuspended("openai", now)).toBe(false);
    noteLocalOutcome("anthropic", "network", now);
    expect(locallySuspended("anthropic", now)).toBe(false);
  });

  it("ikisi de kapalıysa kapı sağlayıcıya hiç gitmeden hemen döner; yönetici testi kesiciyi atlar", async () => {
    noteLocalOutcome("anthropic", "credit");
    noteLocalOutcome("openai", "auth");
    vi.stubEnv("ANTHROPIC_API_KEY", "a");
    vi.stubEnv("OPENAI_API_KEY", "o");
    const fetchImpl = vi.fn();
    const request = { instructions: "i", userText: "u", schema: { type: "object" }, schemaName: "t", schemaDescription: "d", maxOutputTokens: 10 };
    await expect(requestStructuredJson(request, { fetchImpl, recordHealth: false, budget: false })).rejects.toMatchObject({ code: "ai-provider-suspended" });
    expect(fetchImpl).not.toHaveBeenCalled();
    fetchImpl.mockResolvedValue(new Response(JSON.stringify({ content: [{ type: "tool_use", name: "t", input: { ok: true } }] }), { status: 200 }));
    await requestStructuredJson(request, { fetchImpl, providers: [configs[0]], recordHealth: false, budget: false }).catch(() => undefined);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });

  it("yanlış yapıştırılmış model adı varsayılana döner", () => {
    expect(resolveAiProviders({ ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "claude haiku" })[0].model).toBe("claude-haiku-5-5");
    expect(resolveAiProviders({ ANTHROPIC_API_KEY: "k", ANTHROPIC_MODEL: "\"claude-opus-5-5\"" })[0].model).toBe("claude-opus-5-5");
    expect(resolveAiProviders({ OPENAI_API_KEY: "k", OPENAI_VISION_MODEL: "gpt‑4.1‑mini" })[0].model).toBe("gpt-4.1-mini");
  });
});

describe("yapay zekâsız yanıtın bağlamı", () => {
  it("son mesajı önceki konuşmanın önüne koyar", async () => {
    const { buildFallbackAnalysis } = await import("@/lib/ai/fallback-analysis");
    expect(buildFallbackAnalysis({ message: "Evimi temizletmek istiyorum", history: ["Lavabonun altından su damlıyor"] }).category).not.toBe(buildFallbackAnalysis({ message: "Lavabonun altından su damlıyor" }).category);
    expect(buildFallbackAnalysis({ message: "Evimi temizletmek istiyorum", history: ["Lavabonun altından su damlıyor"] }).category).toBe(buildFallbackAnalysis({ message: "Evimi temizletmek istiyorum" }).category);
    // Kısa onay mesajında konu geçmişten gelir (en yenisi).
    expect(buildFallbackAnalysis({ message: "evet yarın olur", history: ["Evimi temizletmek istiyorum", "Lavabonun altından su damlıyor"] }).category).toBe(buildFallbackAnalysis({ message: "Lavabonun altından su damlıyor" }).category);
    // Eski bir acil durum yeni bir iş isteğini acil yapmaz.
    expect(buildFallbackAnalysis({ message: "Evimi temizletmek istiyorum", history: ["Gaz kokusu var"] }).urgency).not.toBe("emergency");
  });
});
