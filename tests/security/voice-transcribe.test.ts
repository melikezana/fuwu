import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Sesli komutun yedek yazıya dökme ucu: kaynak kontrolü, boyut/tür sınırı, yapılandırma yokken dışarı istek yapmama.
vi.mock("@/lib/logger", () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));
vi.mock("@/lib/security/apiRateLimit", () => ({
  checkApiRateLimit: vi.fn().mockResolvedValue({ allowed: true, limit: 20, remaining: 19, resetAt: Date.now() + 60_000 }),
  getApiRateLimitHeaders: vi.fn().mockReturnValue({}),
}));
import { POST } from "@/app/api/ai-assistant/transcribe/route";
import { checkApiRateLimit } from "@/lib/security/apiRateLimit";

const audio = (bytes: number, type = "audio/m4a") => new File([new Uint8Array(bytes).fill(7)], "ses.m4a", { type });
function req(file: File | null, origin = "https://fuwu.test") {
  const form = new FormData();
  if (file) form.append("audio", file);
  return new NextRequest("https://fuwu.test/api/ai-assistant/transcribe", { method: "POST", headers: { origin }, body: form });
}

beforeEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.mocked(checkApiRateLimit).mockResolvedValue({ allowed: true, limit: 20, remaining: 19, resetAt: Date.now() + 60_000 } as never); });

describe("voice transcription", () => {
  it("rejects cross-site uploads", async () => {
    expect((await POST(req(audio(4096), "https://evil.test"))).status).toBe(403);
  });
  it("does not contact the provider when it is not configured", async () => {
    vi.stubEnv("OPENAI_API_KEY", ""); vi.stubEnv("OPENAI_TRANSCRIBE_MODEL", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const response = await POST(req(audio(4096)));
    expect(response.status).toBe(503); expect((await response.json()).error).toBe("voice_unavailable");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("rejects missing, tiny, oversized and non-audio files before calling the provider", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test"); vi.stubEnv("OPENAI_TRANSCRIBE_MODEL", "test-transcribe");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect((await POST(req(null))).status).toBe(400);
    expect((await POST(req(audio(100)))).status).toBe(400);
    expect((await POST(req(audio(4096, "image/png")))).status).toBe(400);
    expect((await POST(req(audio(3 * 1024 * 1024)))).status).toBe(413);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("honours the rate limit", async () => {
    vi.mocked(checkApiRateLimit).mockResolvedValue({ allowed: false, limit: 20, remaining: 0, resetAt: Date.now() + 60_000 } as never);
    expect((await POST(req(audio(4096)))).status).toBe(429);
  });
  it("returns only cleaned text and sends Turkish with the configured model", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test"); vi.stubEnv("OPENAI_TRANSCRIBE_MODEL", "test-transcribe");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ text: "  Mutfakta​ su   kaçağı var  " }), { status: 200 }));
    const response = await POST(req(audio(4096)));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "Mutfakta su kaçağı var" });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toBe("https://api.openai.com/v1/audio/transcriptions");
    const sent = (init as RequestInit).body as FormData;
    expect(sent.get("model")).toBe("test-transcribe"); expect(sent.get("language")).toBe("tr");
  });
  it("uses the current transcription model when no model is configured", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test"); vi.stubEnv("OPENAI_TRANSCRIBE_MODEL", "");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ text: "Kombi çalışmıyor" }), { status: 200 }));
    expect((await POST(req(audio(4096)))).status).toBe(200);
    expect(((fetchSpy.mock.calls[0][1] as RequestInit).body as FormData).get("model")).toBe("gpt-transcribe");
  });
  it("hides provider failures behind a generic error", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test"); vi.stubEnv("OPENAI_TRANSCRIBE_MODEL", "test-transcribe");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("upstream secret detail", { status: 500 }));
    const response = await POST(req(audio(4096)));
    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain("secret");
  });
});
