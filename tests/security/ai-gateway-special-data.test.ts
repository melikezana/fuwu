import { describe, expect, it } from "vitest";
import { requestStructuredJson } from "@/lib/ai/model-gateway";

// KVKK m.6: özel nitelikli veri ve kişisel veri hiçbir sağlayıcıya ham hâliyle gitmez (OpenAI ve Anthropic yolu).
describe("model geçidi: sağlayıcıya giden metin", () => {
  const sent: string[] = [];
  const fetchImpl = async (_url: string | URL | Request, init?: RequestInit) => {
    sent.push(String(init?.body ?? ""));
    return new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ ok: true }) }] }], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
  };

  it("sağlık/köken ifadeleri ve telefon maskelenir; ev sorunu metni aynen kalır", async () => {
    const userText = "Kanser hastasıyım, banyoya tutunma barı taktırmak istiyorum. Numaram 0532 123 45 67. Ben Kürdüm.";
    await requestStructuredJson(
      { instructions: "test", maxOutputTokens: 64, schema: { type: "object" }, schemaDescription: "test", schemaName: "test", userText, feature: "test" },
      { fetchImpl: fetchImpl as never, providers: [{ provider: "openai", apiKey: "sk-test", model: "gpt-test" }], recordHealth: false, budget: false },
    ).catch(() => null);
    expect(sent.length).toBeGreaterThan(0);
    const body = sent.join("\n");
    expect(body).toContain("tutunma barı");
    expect(body).toContain("[özel nitelikli veri]");
    expect(body).toContain("[telefon]");
    expect(body).not.toMatch(/kanser|Kürd|0532/i);
  });
});
