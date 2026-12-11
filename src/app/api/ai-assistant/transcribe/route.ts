import { NextRequest, NextResponse } from "next/server";
import { parseFuwiLocale, type FuwiLocale } from "@/lib/ai/locale";
import { logWarn } from "@/lib/logger";
import { checkApiRateLimit, getApiRateLimitHeaders } from "@/lib/security/apiRateLimit";
import { assertSameOrigin, boundRequestBody, RequestBoundaryError } from "@/lib/security/requestBoundary";

/**
 * Sesli komut için yedek yazıya dökme.
 *
 * Cihazın kendi konuşma tanıması olmadığında (Expo Go, Instagram uygulama içi tarayıcısı, Firefox)
 * kısa ses kaydı buraya gelir ve OpenAI'nin yazıya dökme modeline iletilir. Ses ve metin
 * FUWU'da saklanmaz, günlüklere yazılmaz. Model adı OPENAI_TRANSCRIBE_MODEL ile değişir; boşsa gpt-transcribe.
 */

const transcribeRateLimitConfig = { action: "api.ai-assistant.transcribe", limit: 20, windowMs: 10 * 60 * 1000 } as const;
const maxAudioBytes = 2 * 1024 * 1024;
const minAudioBytes = 1024;
const audioTypes = new Set(["audio/m4a", "audio/x-m4a", "audio/mp4", "audio/aac", "audio/mpeg", "audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "video/mp4", "video/webm"]);
const extensions: Record<string, string> = { "audio/m4a": "m4a", "audio/x-m4a": "m4a", "audio/mp4": "m4a", "video/mp4": "m4a", "audio/aac": "aac", "audio/mpeg": "mp3", "audio/webm": "webm", "video/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-wav": "wav" };
// Alan sözlüğü: tanımanın hizmet adlarını doğru yazmasına yardım eder.
const vocabulary = "FUWU, Fuwi, usta, usta olmak istiyorum, tesisat, su kaçağı, musluk, batarya, klozet, sifon, tıkanıklık, elektrik, priz, sigorta, avize, kombi, petek, klima, çilingir, kapıda kaldım, boya badana, mobilya montajı, nakliye, halı yıkama, ev temizliği, tadilat, Kadıköy, Beşiktaş, Üsküdar, Ataşehir.";

function json(body: Record<string, unknown>, init?: ResponseInit) {
  return NextResponse.json(body, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } });
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const bytes = await boundRequestBody(request, maxAudioBytes + 64 * 1024);
    request = new NextRequest(request.url, { method: request.method, headers: request.headers, body: bytes });
  } catch (error) {
    return json({ error: error instanceof RequestBoundaryError && error.status === 413 ? "voice_too_long" : "forbidden" }, { status: error instanceof RequestBoundaryError ? error.status : 400 });
  }

  const rateLimit = await checkApiRateLimit(request, transcribeRateLimitConfig);
  if (!rateLimit.allowed) return json({ error: "rate_limit" }, { status: 429, headers: getApiRateLimitHeaders(rateLimit) });

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  // Model adı boşsa OpenAI'nin güncel yazıya dökme modeli (gpt-4o-*-transcribe ve whisper-1 Şubat 2027'de kapanıyor).
  const configured = process.env.OPENAI_TRANSCRIBE_MODEL?.trim().replace(/^["']|["']$/g, "") ?? "";
  const model = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(configured) ? configured : "gpt-transcribe";
  if (!apiKey) return json({ error: "voice_unavailable" }, { status: 503 });

  let audio: File;
  let language: FuwiLocale = "tr";
  try {
    const form = await request.formData();
    language = parseFuwiLocale(form.get("language"));
    const value = form.get("audio");
    if (!(value instanceof File)) throw new Error("missing");
    audio = value;
  } catch {
    return json({ error: "invalid_audio" }, { status: 400 });
  }
  const type = audio.type.split(";")[0].trim().toLowerCase();
  if (!audioTypes.has(type) || audio.size < minAudioBytes || audio.size > maxAudioBytes) return json({ error: audio.size > maxAudioBytes ? "voice_too_long" : "invalid_audio" }, { status: 400 });

  const upstream = new FormData();
  upstream.append("file", new File([await audio.arrayBuffer()], `ses.${extensions[type] ?? "m4a"}`, { type }));
  upstream.append("model", model);
  // Seçilen dil (tr, en, ar, ru). Türkçe hizmet sözlüğü yalnızca Türkçede verilir; başka dili Türkçeye çekmesin.
  upstream.append("language", language);
  upstream.append("response_format", "json");
  if (language === "tr") upstream.append("prompt", vocabulary);

  try {
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: upstream,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      logWarn("Voice transcription provider returned an error.", { status: response.status });
      return json({ error: "voice_failed" }, { status: 502 });
    }
    const data = (await response.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof data?.text === "string" ? data.text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 500) : "";
    if (!text) return json({ error: "voice_empty" }, { status: 422 });
    return json({ text });
  } catch {
    logWarn("Voice transcription request failed.", {});
    return json({ error: "voice_failed" }, { status: 502 });
  }
}
