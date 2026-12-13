import * as Speech from "expo-speech";
import { create } from "zustand";
import { speechCode, type FuwiLang } from "./lang";
import { readPref, writePref } from "./prefs";
import { pushVoiceLevel } from "./voiceLevel";

// Fuwi şu an konuşuyor mu (nokta konuşma hâline geçer). Her cümle bir numara alır; eski cümlenin geç gelen
// "bitti" olayı yenisini susturmaz.
let speakingId = 0;
export const useSpeaking = create<{ speaking: boolean }>(() => ({ speaking: false }));
const done = (id: number) => { if (id === speakingId) useSpeaking.setState({ speaking: false }); };

// Fuwi'nin sesli cevabı: cihazın kendi konuşma sentezi (expo-speech; ses dışarı gönderilmez).
// Açık/kapalı tercihi telefonda saklanır. Sessiz modda iOS sesi kısabilir; bu durumda yazı yine görünür.

export const useSpeakerPref = create<{ enabled: boolean; setEnabled: (value: boolean) => void }>((set) => ({
  enabled: readPref<boolean>("fuwiSes", true),
  setEnabled: (value) => { writePref("fuwiSes", value); if (!value) { void Speech.stop(); done(speakingId); } set({ enabled: value }); },
}));

/** Cümleyi seçili dilde okur; bitince (ya da okunamazsa) çözülür. Kapalıysa hemen çözülür. */
export function speak(text: string, lang: FuwiLang): Promise<void> {
  return new Promise((resolve) => {
    const clean = text.replace(/[•“”«»~]/g, "").trim().slice(0, 400);
    if (!useSpeakerPref.getState().enabled || !clean) { resolve(); return; }
    let ended = false;
    const id = ++speakingId;
    const finish = () => { if (!ended) { ended = true; clearTimeout(guard); done(id); resolve(); } };
    // Bazı cihazlar bitiş olayını atlar: süre tahminiyle güvenlik zamanlayıcısı.
    const guard = setTimeout(finish, Math.max(3500, clean.length * 85));
    void Speech.stop();
    useSpeaking.setState({ speaking: true });
    // Her sözcükte nokta hafifçe büyür (destekleyen cihazlarda).
    Speech.speak(clean, { language: speechCode(lang), rate: 1.0, onDone: finish, onStopped: finish, onError: finish, onBoundary: () => pushVoiceLevel(0.45 + Math.random() * 0.35) });
  });
}

export function stopSpeaking() {
  void Speech.stop();
  done(speakingId);
}
