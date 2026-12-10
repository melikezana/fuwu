import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "@/lib/api";
import { readPref, writePref } from "@/lib/prefs";

/**
 * Anlık bildirim: "Ustan yola çıktı", "İş tamamlandı", "Ustandan yeni mesaj".
 * İzin bağlamında istenir (ilk sipariş ekranında), uygulama açılışında değil. Token yalnızca
 * oturum açıkken sunucuya yazılır; çıkışta silinir. Simülatörde ve izin yoksa hiçbir şey yapmaz.
 */

const ASKED_KEY = "push.asked";
let current: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  // AndroidImportance alt modülden yeniden dışa aktarılır; eslint çözücüsü bunu izlemiyor (tür denetimi geçer).
  // eslint-disable-next-line import/namespace
  await Notifications.setNotificationChannelAsync("orders", { name: "Siparişler", importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 120, 200], lightColor: "#FF6500" });
}

function projectId() {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
}

/**
 * Bildirim kaydı. prompt=false: yalnızca izin zaten verilmişse token'ı yeniler (sessiz).
 * prompt=true: izin henüz sorulmadıysa sistem penceresini bir kez açar.
 */
export async function registerForPush({ prompt }: { prompt: boolean }): Promise<boolean> {
  try {
    if (!Device.isDevice || (Platform.OS !== "ios" && Platform.OS !== "android")) return false;
    await ensureChannel();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      if (!prompt || readPref(ASKED_KEY, false)) return false;
      writePref(ASKED_KEY, true);
      status = (await Notifications.requestPermissionsAsync()).status;
      if (status !== "granted") return false;
    }
    const token = (await Notifications.getExpoPushTokenAsync({ projectId: projectId() })).data;
    if (!token) return false;
    await api("/api/account/push-token", { method: "POST", auth: true, body: { token, platform: Platform.OS } });
    current = token;
    return true;
  } catch {
    return false;
  }
}

/** Çıkışta bu cihaz bildirimden çıkarılır (oturum kapanmadan önce çağrılır). */
export async function unregisterPush() {
  if (!current) return;
  const token = current;
  current = null;
  await api("/api/account/push-token", { method: "DELETE", auth: true, body: { token } }).catch(() => undefined);
}

/** Bildirime dokununca ilgili sipariş ya da mesaj ekranı açılır. Yalnızca uygulama içi yollar. */
export function pathFromNotification(data: unknown): string | null {
  const path = data && typeof data === "object" && "path" in data ? (data as { path: unknown }).path : null;
  return typeof path === "string" && /^\/(siparis|mesaj|usta-is)\/[0-9a-f-]{36}$/.test(path) ? path : null;
}

/** Usta bildirimi (yeni randevu, iptal…) usta panelinde açılır: iş yönetimi sitededir. */
export function providerOrderFromPath(path: string): string | null {
  const match = /^\/usta-is\/([0-9a-f-]{36})$/.exec(path);
  return match ? match[1] : null;
}
