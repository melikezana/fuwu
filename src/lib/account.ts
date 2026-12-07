import { api } from "./api";

/** Web ile aynı onay metni: hesap tek bir yanlış dokunuşla silinmesin. */
export const ACCOUNT_DELETE_CONFIRMATION = "HESABIMI_SIL";

/** Hesabı kalıcı olarak siler (App Store 5.1.1(v), Google Play, KVKK). Süren sipariş varsa sunucu reddeder. */
export async function deleteAccount(): Promise<"erase" | "retain"> {
  const r = await api<{ ok: boolean; mode: "erase" | "retain" }>("/api/account/delete", { method: "POST", auth: true, body: { confirm: ACCOUNT_DELETE_CONFIRMATION } });
  return r.mode;
}
