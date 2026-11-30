import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { logWarn } from "@/lib/logger";

type VerificationCodeSupabaseClient = SupabaseClient<Database>;

const verificationCodeMinimum = 100000;
const verificationCodeRange = 900000;

export function generateCustomerVerificationCode() {
  const limit = Math.floor(2 ** 32 / verificationCodeRange) * verificationCodeRange;
  let value: number;
  do { value = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]; } while (value >= limit);
  const randomValue = value % verificationCodeRange;

  return String(randomValue + verificationCodeMinimum).padStart(6, "0");
}

export function normalizeCustomerVerificationCode(value: string | null | undefined) {
  return value?.replace(/\D/g, "").slice(0, 6) ?? "";
}

export async function generateUniqueCustomerVerificationCode(
  supabase: VerificationCodeSupabaseClient,
) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateCustomerVerificationCode();
    const { data, error } = await supabase
      .from("service_requests")
      .select("id")
      .eq("confirmation_code", code)
      .limit(1)
      .maybeSingle();

    if (error) {
      logWarn("Legacy reference uniqueness check failed.", { code: error.code });
      return code;
    }

    if (!data?.id) {
      return code;
    }
  }

  return generateCustomerVerificationCode();
}
