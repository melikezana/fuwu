/**
 * Sağlayıcıdan bağımsız yapay zekâ kapısı.
 *
 * FUWU'nun yapay zekâ özellikleri tek bir sağlayıcıya bağlı kalmaz: hangi anahtar ve model
 * tanımlıysa o kullanılır, ikisi de tanımlıysa ilki düşerse diğeri denenir, hiçbiri yoksa
 * çağıran taraf kural tabanlı yedeğe geçer. Model adı koda gömülmez; ortam değişkeninden gelir.
 *
 * Yalnızca sunucuda çalışır. Anahtarlar asla istemciye ya da günlüklere yazılmaz.
 */

import { consumeAiFeatureBudget } from "./budget";
import { redactForModel, redactSpecialCategories } from "./guardrails";
import { availableProviders } from "./circuit";
import { recordAiOutcome } from "./health";
import { recordAiUsage } from "./usage";

export type AiProviderName = "anthropic" | "openai";

export type AiProviderConfig = {
  apiKey: string;
  model: string;
  provider: AiProviderName;
};

export type StructuredJsonRequest = {
  /** Maliyet raporu için özellik adı (fuwi, order-assist, admin-check). */
  feature?: string;
  /** data:image/(jpeg|png|webp);base64,... biçiminde isteğe bağlı görsel. */
  imageDataUrl?: string | null;
  instructions: string;
  maxOutputTokens: number;
  schema: Record<string, unknown>;
  schemaDescription: string;
  schemaName: string;
  timeoutMs?: number;
  userText: string;
};

export type AiUsage = { inputTokens: number; outputTokens: number; cachedInputTokens: number };
export type StructuredJsonResult = {
  json: unknown;
  provider: AiProviderName;
  requestId: string | null;
  /** Sağlayıcının bildirdiği token kullanımı (maliyet ölçümü için); yoksa null. */
  usage: AiUsage | null;
};

type Env = Record<string, string | undefined>;
type FetchLike = typeof fetch;

export class AiGatewayError extends Error {
  code: string;
  /** Sağlayıcının hata türü (ör. authentication_error, insufficient_quota). Ham mesaj taşınmaz. */
  errorType: string | null;
  httpStatus: number | null;
  provider: AiProviderName | null;
  requestId: string | null;

  constructor(code: string, details: { errorType?: string | null; httpStatus?: number | null; provider?: AiProviderName | null; requestId?: string | null } = {}) {
    super(code);
    this.name = "AiGatewayError";
    this.code = code;
    this.errorType = details.errorType ?? null;
    this.httpStatus = details.httpStatus ?? null;
    this.provider = details.provider ?? null;
    this.requestId = details.requestId ?? null;
  }
}

const providerEnv: Record<AiProviderName, { key: string; model: string }> = {
  anthropic: { key: "ANTHROPIC_API_KEY", model: "ANTHROPIC_MODEL" },
  openai: { key: "OPENAI_API_KEY", model: "OPENAI_VISION_MODEL" },
};

const defaultOrder: AiProviderName[] = ["anthropic", "openai"];
const imageDataUrlPattern = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Model adı girilmediyse kullanılacak varsayılan: yalnızca anahtar eklemek yapay zekâyı açmaya yeter.
 * Panelde model adı yazılırsa o kullanılır.
 */
export const DEFAULT_AI_MODELS: Record<AiProviderName, string> = { anthropic: "claude-haiku-5-5", openai: "gpt-6-luna" };

/**
 * Düşünen (reasoning) OpenAI modelleri (gpt-5 ve sonrası, o-serisi) için çaba düzeyi. "low": Fuwi'nin kısa
 * yapılandırılmış cevabı için yeterli ve hızlıdır. Eski modellere (gpt-4.1 vb.) bu alan gönderilmez; gönderilirse
 * istek reddedilir.
 */
export function openAiReasoningEffort(model: string): "low" | null {
  return /^(gpt-([5-9]|\d{2})|o\d)/i.test(model) ? "low" : null;
}

/** Düşünen modelde düşünme belirteçleri de çıktı sınırından düşer; cevap yarıda kesilmesin diye pay eklenir. */
export function openAiOutputBudget(model: string, maxOutputTokens: number) {
  return openAiReasoningEffort(model) ? maxOutputTokens + 1500 : maxOutputTokens;
}

export const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/;

function configFor(provider: AiProviderName, env: Env): AiProviderConfig | null {
  const apiKey = env[providerEnv[provider].key]?.trim();
  // Yanlış yapıştırılmış model adı (boşluk, tırnak, Türkçe karakter) sessizce varsayılana döner.
  const configured = env[providerEnv[provider].model]?.trim().replace(/^["']|["']$/g, "") ?? "";
  const model = MODEL_ID.test(configured) ? configured : DEFAULT_AI_MODELS[provider];
  return apiKey ? { apiKey, model, provider } : null;
}

/**
 * Kullanılabilir sağlayıcılar, deneme sırasıyla. AI_PROVIDER tanımlıysa o sağlayıcı öne alınır;
 * anahtarı ya da modeli eksik sağlayıcı listeye girmez.
 */
export function resolveAiProviders(env: Env = process.env): AiProviderConfig[] {
  const preferred = env.AI_PROVIDER?.trim().toLowerCase();
  const order = preferred === "openai" || preferred === "anthropic"
    ? [preferred, ...defaultOrder.filter(name => name !== preferred)]
    : defaultOrder;
  return order.map(name => configFor(name as AiProviderName, env)).filter((config): config is AiProviderConfig => Boolean(config));
}

export function hasAiProvider(env: Env = process.env) {
  return resolveAiProviders(env).length > 0;
}

function safeRequestId(value: string | null) {
  return value && /^[A-Za-z0-9_-]{1,120}$/.test(value) ? value : null;
}

export function buildAnthropicPayload(config: AiProviderConfig, request: StructuredJsonRequest) {
  const content: Array<Record<string, unknown>> = [];
  const image = request.imageDataUrl ? imageDataUrlPattern.exec(request.imageDataUrl) : null;
  if (request.imageDataUrl && !image) throw new AiGatewayError("ai-image-unsupported", { provider: "anthropic" });
  if (image) content.push({ type: "image", source: { type: "base64", media_type: image[1], data: image[2] } });
  content.push({ type: "text", text: request.userText });
  return {
    model: config.model,
    max_tokens: request.maxOutputTokens,
    // Uzun ve sabit sistem talimatı (Fuwi bilgi tabanı) önbelleğe alınır: tekrarlanan isteklerde maliyet ve süre düşer.
    system: [{ type: "text", text: request.instructions, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
    // Yapılandırılmış çıktı: model tek bir aracı çağırmaya zorlanır, aracın girdisi şemaya uyan JSON'dur.
    tools: [{ name: request.schemaName, description: request.schemaDescription, input_schema: request.schema }],
    tool_choice: { type: "tool", name: request.schemaName },
  };
}

export function buildOpenAiPayload(config: AiProviderConfig, request: StructuredJsonRequest) {
  const content: Array<Record<string, unknown>> = [{ type: "input_text", text: request.userText }];
  if (request.imageDataUrl) {
    if (!imageDataUrlPattern.test(request.imageDataUrl)) throw new AiGatewayError("ai-image-unsupported", { provider: "openai" });
    content.push({ type: "input_image", image_url: request.imageDataUrl, detail: "auto" });
  }
  return {
    model: config.model,
    instructions: request.instructions,
    input: [{ role: "user", content }],
    max_output_tokens: openAiOutputBudget(config.model, request.maxOutputTokens),
    ...(openAiReasoningEffort(config.model) ? { reasoning: { effort: openAiReasoningEffort(config.model) } } : {}),
    store: false,
    text: { format: { type: "json_schema", name: request.schemaName, description: request.schemaDescription, schema: request.schema, strict: true } },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Sağlayıcı yanıtındaki kullanım sayaçları; biçim bilinmiyorsa null (uydurulmaz). */
export function extractUsage(payload: unknown, provider: AiProviderName): AiUsage | null {
  if (!isRecord(payload) || !isRecord(payload.usage)) return null;
  const u = payload.usage;
  const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0);
  if (provider === "anthropic") {
    const cached = num(u.cache_read_input_tokens);
    return { inputTokens: num(u.input_tokens) + cached + num(u.cache_creation_input_tokens), outputTokens: num(u.output_tokens), cachedInputTokens: cached };
  }
  const details = isRecord(u.input_tokens_details) ? u.input_tokens_details : {};
  return { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens), cachedInputTokens: num(details.cached_tokens) };
}

export function extractAnthropicJson(payload: unknown, schemaName: string): unknown {
  if (!isRecord(payload) || !Array.isArray(payload.content)) return undefined;
  const block = payload.content.find(item => isRecord(item) && item.type === "tool_use" && item.name === schemaName);
  return isRecord(block) && isRecord(block.input) ? block.input : undefined;
}

export function extractOpenAiJson(payload: unknown): unknown {
  if (!isRecord(payload)) return undefined;
  let text = typeof payload.output_text === "string" ? payload.output_text : "";
  if (!text.trim() && Array.isArray(payload.output)) {
    for (const item of payload.output) {
      if (!isRecord(item) || !Array.isArray(item.content)) continue;
      const part = item.content.find(entry => isRecord(entry) && entry.type === "output_text" && typeof entry.text === "string");
      if (isRecord(part)) { text = String(part.text); break; }
    }
  }
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Hata gövdesinden yalnızca makine okunur türü çıkarır (Anthropic: error.type, OpenAI: error.code
 * ya da error.type). Anthropic kredi bitince 400 invalid_request_error döndüğü için mesajda
 * "credit balance" geçiyorsa tür credit_balance_too_low olarak işaretlenir. Mesajın kendisi dönmez.
 */
export async function readProviderErrorType(response: Response): Promise<string | null> {
  try {
    const raw = (await response.text()).slice(0, 4000);
    const payload: unknown = JSON.parse(raw);
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    if (!error) return null;
    const message = typeof error.message === "string" ? error.message.toLowerCase() : "";
    if (message.includes("credit balance")) return "credit_balance_too_low";
    const candidate = [error.code, error.type].find(value => typeof value === "string" && /^[a-z0-9_.-]{1,60}$/i.test(value));
    return typeof candidate === "string" ? candidate : null;
  } catch {
    return null;
  }
}

async function callProvider(config: AiProviderConfig, request: StructuredJsonRequest, fetchImpl: FetchLike): Promise<StructuredJsonResult> {
  const anthropic = config.provider === "anthropic";
  const url = anthropic ? "https://api.anthropic.com/v1/messages" : "https://api.openai.com/v1/responses";
  const headers: Record<string, string> = anthropic
    ? { "content-type": "application/json", "x-api-key": config.apiKey, "anthropic-version": "2023-06-01" }
    : { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` };
  const body = JSON.stringify(anthropic ? buildAnthropicPayload(config, request) : buildOpenAiPayload(config, request));

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetchImpl(url, { method: "POST", headers, body, signal: AbortSignal.timeout(request.timeoutMs ?? 25_000) });
    } catch {
      // Ağ hatası ya da zaman aşımı; ayrıntı (anahtar içerebilecek başlıklar) taşınmaz.
      throw new AiGatewayError("ai-network-error", { provider: config.provider });
    }
    const requestId = safeRequestId(response.headers.get(anthropic ? "request-id" : "x-request-id"));
    if (response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      const json = anthropic ? extractAnthropicJson(payload, request.schemaName) : extractOpenAiJson(payload);
      if (json === undefined) throw new AiGatewayError("ai-output-invalid", { provider: config.provider, requestId });
      return { json, provider: config.provider, requestId, usage: extractUsage(payload, config.provider) };
    }
    if (attempt === 1 && (response.status === 429 || response.status >= 500)) {
      await new Promise(resolve => setTimeout(resolve, 600));
      continue;
    }
    throw new AiGatewayError("ai-request-failed", { errorType: await readProviderErrorType(response), httpStatus: response.status, provider: config.provider, requestId });
  }
  throw new AiGatewayError("ai-request-failed", { provider: config.provider });
}

/**
 * Şemaya uyan JSON ister. Sağlayıcılar sırayla denenir; hepsi başarısız olursa son hata fırlatılır.
 * Çağıran taraf dönen JSON'u kendi doğrulayıcısından geçirmek zorundadır: model çıktısı güvenilmez veridir.
 */
export async function requestStructuredJson(
  request: StructuredJsonRequest,
  options: { fetchImpl?: FetchLike; providers?: AiProviderConfig[]; recordHealth?: boolean; budget?: boolean } = {},
): Promise<StructuredJsonResult> {
  // Açıkça verilen sağlayıcılar (yönetici testi) her zaman denenir; diğer çağrılarda kalıcı hatası
  // (kredi, anahtar, izin, model) bilinen sağlayıcı birkaç dakika atlanır ve kullanıcı beklemez.
  const providers = options.providers ?? (await availableProviders(resolveAiProviders()));
  if (!providers.length) throw new AiGatewayError(options.providers || resolveAiProviders().length === 0 ? "ai-provider-not-configured" : "ai-provider-suspended");
  if (options.budget !== false && !(await consumeAiFeatureBudget())) throw new AiGatewayError("ai-budget-exhausted");
  // Kişisel veri sağlayıcıya gitmeden maskelenir (telefon, e-posta, IBAN, kart, T.C. kimlik no, bağlantı).
  // Özel nitelikli veri (sağlık, inanç, köken…) de sağlayıcıya gitmez (KVKK m.6; yapay zekâ tavsiyeleri).
  const safeRequest: StructuredJsonRequest = { ...request, userText: redactSpecialCategories(redactForModel(request.userText)).text };
  let lastError: unknown = null;
  for (const config of providers) {
    try {
      const result = await callProvider(config, safeRequest, options.fetchImpl ?? fetch);
      if (options.recordHealth !== false) recordAiOutcome(config.provider, config.model, null);
      recordAiUsage(config.provider, config.model, request.feature ?? "fuwi", result.usage);
      return result;
    } catch (error) {
      // Görsel biçimi gibi istek kaynaklı hatalar sağlayıcının sağlığını göstermez.
      if (options.recordHealth !== false && !(error instanceof AiGatewayError && error.code === "ai-image-unsupported")) recordAiOutcome(config.provider, config.model, error);
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new AiGatewayError("ai-request-failed");
}
