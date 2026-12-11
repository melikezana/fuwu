import "./storage-install";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { isConfigured, SUPABASE_KEY, SUPABASE_URL } from "./config";

// Oturum cihazda saklanır; uygulama kapanıp açılınca kullanıcı girişli kalır.
export const supabase: SupabaseClient | null = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      // PKCE: e-postadaki giriş bağlantısı yalnızca kodu isteyen bu telefonda oturuma çevrilebilir.
      auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: "pkce" },
    })
  : null;

if (supabase) {
  const client = supabase;
  AppState.addEventListener("change", (state) => {
    if (state === "active") client.auth.startAutoRefresh();
    else client.auth.stopAutoRefresh();
  });
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
