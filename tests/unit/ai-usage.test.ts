import { describe, expect, it } from "vitest";
import { extractUsage } from "@/lib/ai/model-gateway";

// Yapay zekâ maliyet ölçümü: sağlayıcı sayaçları doğru okunur; bilinmeyen biçimde uydurulmaz (null).
describe("extractUsage", () => {
  it("Anthropic: önbellekten okunan girdi toplam girdiye dahil, ayrıca cached olarak raporlanır", () => {
    expect(extractUsage({ usage: { input_tokens: 100, cache_read_input_tokens: 900, cache_creation_input_tokens: 0, output_tokens: 50 } }, "anthropic")).toEqual({ inputTokens: 1000, outputTokens: 50, cachedInputTokens: 900 });
  });
  it("OpenAI: input/output ve input_tokens_details.cached_tokens", () => {
    expect(extractUsage({ usage: { input_tokens: 400, output_tokens: 80, input_tokens_details: { cached_tokens: 300 } } }, "openai")).toEqual({ inputTokens: 400, outputTokens: 80, cachedInputTokens: 300 });
  });
  it("usage yoksa ya da bozuksa null; negatif/sonsuz sayılar sıfırlanır", () => {
    expect(extractUsage({ content: [] }, "anthropic")).toBeNull();
    expect(extractUsage(null, "openai")).toBeNull();
    expect(extractUsage({ usage: { input_tokens: -5, output_tokens: Number.NaN } }, "openai")).toEqual({ inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 });
  });
});
