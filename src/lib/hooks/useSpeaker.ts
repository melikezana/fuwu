"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { pushVoiceLevel } from "@/lib/fuwi/voice-level";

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
// Fuwi şu an konuşuyor mu (nokta konuşma hâline geçer). Her yeni cümle bir numara alır; eski cümlenin
// geç gelen "bitti" olayı yenisini susturmaz.
const SPEAKING = "fuwu:fuwi-konusuyor";
let speakingId = 0;
let speakingNow = false;
function setSpeaking(id: number, value: boolean) {
  if (!value && id !== speakingId) return;
  if (speakingNow === value) return;
  speakingNow = value;
  window.dispatchEvent(new Event(SPEAKING));
}
function subscribeSpeaking(onChange: () => void) {
  window.addEventListener(SPEAKING, onChange);
  return () => window.removeEventListener(SPEAKING, onChange);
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
  const speaking = useSyncExternalStore(subscribeSpeaking, () => speakingNow, () => false);

  const setEnabled = useCallback((value: boolean) => {
    try { localStorage.setItem(KEY, value ? "on" : "off"); } catch { /* yalnızca bu oturum */ }
    if (!value && supportedNow()) { window.speechSynthesis.cancel(); setSpeaking(speakingId, false); }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const stop = useCallback(() => { if (supportedNow()) window.speechSynthesis.cancel(); setSpeaking(speakingId, false); }, []);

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
    const id = ++speakingId;
    const finish = () => { if (!done) { done = true; window.clearTimeout(guard); setSpeaking(id, false); resolve(); } };
    // Bazı tarayıcılar onend olayını atlar: süre tahminiyle güvenlik zamanlayıcısı.
    const guard = window.setTimeout(finish, Math.max(3500, text.length * 85));
    utterance.onend = finish;
    utterance.onerror = finish;
    // Her sözcükte nokta hafifçe büyür (sentez sesinin kendisine tarayıcıda erişilemez).
    utterance.onboundary = () => pushVoiceLevel(0.45 + Math.random() * 0.35);
    setSpeaking(id, true);
    synth.speak(utterance);
  }), [lang]);

  return useMemo(() => ({ supported, enabled, setEnabled, speak, speaking, stop, unlock }), [supported, enabled, setEnabled, speak, speaking, stop, unlock]);
}
