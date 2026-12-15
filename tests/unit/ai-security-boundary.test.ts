import { describe, expect, it } from "vitest";
import { buildAnthropicPayload, buildOpenAiPayload } from "@/lib/ai/model-gateway";
import { redactContact, scrubAssistantText } from "@/lib/ai/guardrails";

// Yapay zekâ sınırı: model yalnızca şemaya uyan JSON üretir; veritabanı, dosya ya da ağ aracı yoktur.
// Usta araması, sipariş ve kullanıcı verisi modelden SONRA sunucuda, oturumun yetkisiyle çalışır.
const request = {
  schemaName: "fuwu_test", schemaDescription: "test", instructions: "x", userText: "y",
  schema: { type: "object", properties: {}, additionalProperties: false }, maxOutputTokens: 100, timeoutMs: 1000, feature: "fuwi",
} as never;

describe("AI boundary: model has no tool except the forced JSON schema", () => {
  it("Anthropic payload exposes exactly one tool: the output schema", () => {
    const payload = buildAnthropicPayload({ name: "anthropic", apiKey: "k", model: "m", baseUrl: "https://example.invalid" } as never, request) as { tools: Array<{ name: string }>; tool_choice: unknown };
    expect(payload.tools).toHaveLength(1);
    expect(payload.tools[0].name).toBe("fuwu_test");
    expect(payload.tool_choice).toEqual({ type: "tool", name: "fuwu_test" });
    expect(JSON.stringify(payload)).not.toMatch(/supabase|postgres|sql|service_role|fetch|http_request|bash/i);
  });
  it("OpenAI payload uses a strict JSON schema and no function tools", () => {
    const payload = buildOpenAiPayload({ name: "openai", apiKey: "k", model: "gpt-x", baseUrl: "https://example.invalid" } as never, request) as Record<string, unknown>;
    expect(payload.tools ?? []).toEqual([]);
    expect(JSON.stringify(payload)).toContain("fuwu_test");
    expect(JSON.stringify(payload)).not.toMatch(/supabase|postgres|service_role/i);
  });
});

describe("redactContact: notes and briefs never carry raw contact data to the other side", () => {
  it("masks phone, e-mail, IBAN and links with labels", () => {
    const text = "Beni 0532 111 22 33 ya da +90 (216) 555 44 33'ten ara, mail ali@example.com, IBAN TR12 0001 0002 0003 0004 0005 06, site www.ornek.com";
    const out = redactContact(text);
    expect(out).not.toMatch(/0532|216\) 555|example\.com|TR12|ornek\.com/);
    expect(out).toContain("[numara gizlendi]");
    expect(out).toContain("[e-posta gizlendi]");
    expect(out).toContain("[IBAN gizlendi]");
    expect(out).toContain("[bağlantı gizlendi]");
  });
  it("keeps ordinary job text intact", () => {
    expect(redactContact("Kapı zili bozuk, arka kapıdan gelin; 3. kat, daire 12.")).toBe("Kapı zili bozuk, arka kapıdan gelin; 3. kat, daire 12.");
  });
  it("scrubAssistantText also drops markup and contact data from model output", () => {
    expect(scrubAssistantText("<script>x</script> Ara: 05321112233 ya da bit.ly/abc")).not.toMatch(/script|0532|bit\.ly/);
  });
});
