import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";
import { supabase } from "@/lib/supabase";
import { unregisterPush } from "@/lib/push";

type AuthState = {
  session: Session | null;
  ready: boolean;
  init: () => () => void;
  signOut: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => ({
  session: null,
  ready: !supabase,
  init: () => {
    if (!supabase) return () => {};
    supabase.auth.getSession().then(({ data }) => set({ session: data.session, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => set({ session, ready: true }));
    return () => data.subscription.unsubscribe();
  },
  signOut: async () => {
    // Cihaz bildirimden oturum kapanmadan çıkarılır (silme isteği oturumla yetkilendirilir).
    await unregisterPush();
    await supabase?.auth.signOut();
    set({ session: null });
  },
}));
