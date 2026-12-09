import type { AiProviderName } from "./model-gateway";

/**
 * Bu sunucu örneğinin kendi gözlemi: kalıcı hata (kredi, anahtar, izin, model) alan sağlayıcı
 * 5 dakika atlanır; ilk başarılı yanıtta hemen geri açılır. Veritabanındaki sağlık kaydı diğer
 * örneklerin de aynı kararı vermesini sağlar (bkz. circuit.ts).
 */
export const SUSPEND_MS = 5 * 60_000;
const HARD = new Set(["credit", "auth", "permission", "model"]);
const suspendedUntil = new Map<AiProviderName, number>();

export function noteLocalOutcome(provider: AiProviderName, failureReason: string | null, now = Date.now()) {
  if (!failureReason) suspendedUntil.delete(provider);
  else if (HARD.has(failureReason)) suspendedUntil.set(provider, now + SUSPEND_MS);
}

export function locallySuspended(provider: AiProviderName, now = Date.now()) {
  const until = suspendedUntil.get(provider);
  return until !== undefined && until > now;
}

export function resetCircuitMemory() {
  suspendedUntil.clear();
}
