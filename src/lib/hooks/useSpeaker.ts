"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// Fuwi'nin sesli cevabı (tarayıcının kendi konuşma sentezi; ses dışarı gönderilmez).
// Açık/kapalı tercihi bu cihazda saklanır. iOS Safari ilk konuşmayı ancak bir dokunuşla izin verdiği için
// mikrofona dokunulduğunda `unlock()` boş bir cümleyle sentezi açar.

const KEY = "fuwu:fuwi-ses";
const EVENT = "fuwu:fuwi-ses-change";

function readEnabled() {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}
const supportedNow = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

function pickVoice(lang: string) {
  const voices = window.speechSynthesis.getVoices();
  const base = lang.slice(0, 2).toLowerCase();
  return voices.find(voice => voice.lang.toLowerCase() === lang.toLowerCase() && voice.localService)
    ?? voices.find(voice => voice.lang.toLowerCase() === lang.toLowerCase())
    ?? voices.find(voice => voice.lang.toLowerCase().startsWith(base))
    ?? null;
}

export function useSpeaker(lang: string) {
  const supported = useSyncExternalStore(() => () => {}, supportedNow, () => false);
  const enabled = useSyncExternalStore(subscribe, readEnabled, () => true);

  const setEnabled = useCallback((value: boolean) => {
    try { localStorage.setItem(KEY, value ? "on" : "off"); } catch { /* yalnızca bu oturum */ }
    if (!value && supportedNow()) window.speechSynthesis.cancel();
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const stop = useCallback(() => { if (supportedNow()) window.speechSynthesis.cancel(); }, []);

  const unlock = useCallback(() => {
    if (!supportedNow() || !readEnabled()) return;
    try { window.speechSynthesis.speak(new SpeechSynthesisUtterance(" ")); } catch { /* sessizce geç */ }
  }, []);

  /** Cümleyi okur; bitince (ya da okunamazsa) çözülür. Kapalıysa hemen çözülür. */
  const speak = useCallback((text: string) => new Promise<void>(resolve => {
    if (!supportedNow() || !readEnabled() || !text.trim()) { resolve(); return; }
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[•“”«»]/g, "").slice(0, 400));
    utterance.lang = lang;
    const voice = pickVoice(lang);
    if (voice) utterance.voice = voice;
    utterance.rate = 1.03;
    let done = false;
    const finish = () => { if (!done) { done = true; window.clearTimeout(guard); resolve(); } };
    // Bazı tarayıcılar onend olayını atlar: süre tahminiyle güvenlik zamanlayıcısı.
    const guard = window.setTimeout(finish, Math.max(3500, text.length * 85));
    utterance.onend = finish;
    utterance.onerror = finish;
    synth.speak(utterance);
  }), [lang]);

  return useMemo(() => ({ supported, enabled, setEnabled, speak, stop, unlock }), [supported, enabled, setEnabled, speak, stop, unlock]);
}
