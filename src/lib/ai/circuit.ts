import { SUSPEND_MS, locallySuspended } from "./circuit-memory";
import { isHardFailureDetail } from "./health";
import type { AiProviderConfig, AiProviderName } from "./model-gateway";

/**
 * Devre kesici: kredisi biten ya da anahtarı geçersiz bir sağlayıcıyı her istekte yeniden denemek
 * kullanıcıyı saniyelerce bekletir ve sonuç yine yedek yanıttır. Kalıcı hata kaydı varsa sağlayıcı
 * 5 dakika atlanır, Fuwi kural tabanlı yanıtı anında verir. 5 dakika sonra tek bir istek yeniden dener;
 * başarılı olursa herkes için hemen açılır. Yönetici "Yapay zekâyı dene" testi bu kesiciyi atlar.
 *
 * Kayıt okunamazsa (veritabanı yavaş/erişilemez) hiçbir sağlayıcı atlanmaz: kesici yalnızca hızlandırır,
 * hiçbir zaman yapay zekâyı yanlışlıkla kapatmaz.
 */

type HealthRow = { name: string; passed: boolean; detail: string; checked_at: string };
type Reader = () => Promise<HealthRow[]>;

const CACHE_MS = 30_000;
let cache: { at: number; rows: HealthRow[] } | null = null;

export function resetCircuitCache() {
  cache = null;
}

async function readHealth(): Promise<HealthRow[]> {
  if (process.env.VITEST || process.env.NODE_ENV === "test") return [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  const { createSupabaseServiceRoleClient } = await import("@/lib/supabase/serviceRole");
  const db = createSupabaseServiceRoleClient();
  if (!db) return [];
  const { data } = await db.from("operations_health_checks").select("name,passed,detail,checked_at").in("name", ["ai_anthropic", "ai_openai"]).abortSignal(AbortSignal.timeout(1500));
  return (data ?? []) as HealthRow[];
}

export function suspendedFromRows(rows: HealthRow[], now = Date.now()) {
  const out = new Set<AiProviderName>();
  for (const row of rows) {
    const provider = row.name.replace(/^ai_/, "") as AiProviderName;
    if (provider !== "anthropic" && provider !== "openai") continue;
    const age = now - new Date(row.checked_at).getTime();
    if (!row.passed && Number.isFinite(age) && age >= 0 && age < SUSPEND_MS && isHardFailureDetail(row.detail ?? "")) out.add(provider);
  }
  return out;
}

export async function suspendedProviders(options: { now?: number; read?: Reader } = {}): Promise<Set<AiProviderName>> {
  const now = options.now ?? Date.now();
  let rows: HealthRow[] = [];
  try {
    if (!options.read && cache && now - cache.at < CACHE_MS) rows = cache.rows;
    else {
      rows = await (options.read ?? readHealth)();
      if (!options.read) cache = { at: now, rows };
    }
  } catch {
    rows = [];
  }
  const suspended = suspendedFromRows(rows, now);
  for (const provider of ["anthropic", "openai"] as AiProviderName[]) if (locallySuspended(provider, now)) suspended.add(provider);
  return suspended;
}

export async function availableProviders(providers: AiProviderConfig[], options: { now?: number; read?: Reader } = {}) {
  if (!providers.length) return providers;
  const suspended = await suspendedProviders(options);
  return providers.filter(config => !suspended.has(config.provider));
}
