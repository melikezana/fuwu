import "./storage-install";

// Küçük kullanıcı tercihleri (karşılama görüldü mü, son aramalar, son adres). Okunamazsa varsayılan döner.
const store = () => (globalThis as { localStorage?: Storage }).localStorage;

export function readPref<T>(key: string, fallback: T): T {
  try {
    const raw = store()?.getItem(`fuwu:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writePref(key: string, value: unknown): void {
  try {
    store()?.setItem(`fuwu:${key}`, JSON.stringify(value));
  } catch {
    // Tercih kaydedilemezse uygulama yine çalışır.
  }
}
