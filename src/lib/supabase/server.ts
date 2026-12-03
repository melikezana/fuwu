import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";

import { logWarn } from "@/lib/logger";
import type { Database } from "./types";
import { supabaseFetch } from "./fetch";

export type SupabaseServerConfig = {
  url: string;
  anonKey: string;
};

// Real Supabase values belong in .env.local later. Keep .env.example blank and key-free.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseServerConfigured = Boolean(
  supabaseUrl && supabaseAnonKey,
);

export function getSupabaseServerConfig(): SupabaseServerConfig | null {
  if (!supabaseUrl || !supabaseAnonKey) {
    logWarn(
      "Supabase public server configuration is not set. Add project URL and anon key locally when Supabase is connected.",
    );

    return null;
  }

  return {
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
  };
}

/**
 * Mobil uygulama (iOS/Android) çerez taşımaz; Supabase oturum anahtarını "Authorization: Bearer" başlığıyla gönderir.
 * Anahtar tarayıcı tarafından kendiliğinden eklenmediği için CSRF riski doğurmaz; kullanıcı yine Supabase Auth'ta doğrulanır.
 */
export async function getBearerToken(): Promise<string | null> {
  try {
    const value = (await headers()).get("authorization")?.trim() ?? "";
    const match = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(value);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export async function createClient(origin?: string): Promise<SupabaseClient<Database> | null> {
  const config = getSupabaseServerConfig();

  if (!config) {
    return null;
  }

  const bearer = await getBearerToken();

  if (bearer) {
    // Veritabanı istekleri kullanıcının anahtarıyla gider: RLS ve auth.uid() web'deki gibi çalışır.
    return createServerClient<Database>(config.url, config.anonKey, {
      global: { fetch: supabaseFetch, headers: { Authorization: `Bearer ${bearer}` } },
      cookies: {
        getAll() {
          return [];
        },
        setAll() {},
      },
    });
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.anonKey, {
    global: { fetch: supabaseFetch },
    cookieOptions: { sameSite: "lax", secure: origin ? new URL(origin).protocol === "https:" : process.env.NODE_ENV === "production" },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          logWarn("Supabase cookie write deferred to session middleware.");
          // Server Components cannot write cookies. Auth/proxy wiring will handle this later.
        }
      },
    },
  });
}

export const createSupabaseServerClient = createClient;
