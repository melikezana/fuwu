import * as WebBrowser from "expo-web-browser";
import { api } from "./api";
import { API_URL } from "./config";

/**
 * Siteyi uygulamadaki hesapla giriş yapmış olarak açar (Usta Paneli, Face ID ekleme, usta işleri).
 * Sunucu tek kullanımlık bir giriş bağlantısı üretir; olmazsa giriş sayfası açılır ve kullanıcı oradan devam eder.
 */
export async function openWebSignedIn(path: string) {
  try {
    const { url } = await api<{ url: string }>("/api/auth/handoff", { method: "POST", auth: true, body: { next: path } });
    if (!url.startsWith(`${API_URL}/auth/devam?`)) throw new Error("unexpected_url");
    await WebBrowser.openBrowserAsync(url);
  } catch {
    await WebBrowser.openBrowserAsync(`${API_URL}/login?next=${encodeURIComponent(path)}`);
  }
}
