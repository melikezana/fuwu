// Fuwi noktasının canlılığı (ChatGPT'deki ses noktası gibi): mikrofondaki ve Fuwi'nin konuşmasındaki anlık seviye, 0–1.
// Ses kaydedilmez, hiçbir yere gönderilmez; yalnızca son vuruşun büyüklüğü ve zamanı tutulur, zamanla kendiliğinden söner.

const DECAY_MS = 220;
let value = 0;
let at = 0;

const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Şu andaki seviye; son vuruştan bu yana üstel olarak söner. */
export function readVoiceLevel(now: number = performance.now()) {
  return value * Math.exp(-Math.max(0, now - at) / DECAY_MS);
}

/** Yeni seviye: o anki seviyeden büyükse alınır (mikrofon tepe değeri, sözcük sınırı, yeni ara metin). */
export function pushVoiceLevel(level: number, now: number = performance.now()) {
  const next = clamp(level);
  if (next >= readVoiceLevel(now)) { value = next; at = now; }
}
