import { requireOptionalNativeModule } from "expo";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { api, ApiError } from "./api";
import { speechCode, type FuwiLang } from "./lang";
import { pushVoiceLevel } from "./voiceLevel";

// Sesli komut (varsayılan Türkçe; English, العربية, Русский da seçilebilir), iki yoldan biriyle:
// 1. Cihazın kendi konuşma tanıması (TestFlight / mağaza sürümü; web'de Chrome ve Safari): metin konuşurken canlı yazılır.
// 2. Yoksa (Expo Go, bazı tarayıcılar) kısa bir ses kaydı alınır, sessizlik olunca kendiliğinden biter ve
//    FUWU sunucusunda yazıya dökülür (/api/ai-assistant/transcribe). Ses ve metin saklanmaz.

type Listener = { remove: () => void };
type NativeSpeech = {
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: () => Promise<{ granted: boolean }>;
    start: (options: Record<string, unknown>) => void;
    stop: () => void;
    abort: () => void;
    addListener: (event: string, cb: (e: { results?: { transcript: string }[]; isFinal?: boolean; error?: string; value?: number }) => void) => Listener;
  };
};
type WebRecognition = { lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean; start: () => void; stop: () => void; abort: () => void; onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null };

const MAX_RECORDING_MS = 15_000;
const SILENCE_MS = 1_400;
const NO_SPEECH_MS = 6_000;
// Hizmet adlarını doğru tanımaya yardımcı olan sözcükler (iOS).
const VOCABULARY = ["FUWU", "Fuwi", "usta", "tesisat", "su kaçağı", "musluk", "batarya", "klozet", "sifon", "priz", "sigorta", "avize", "kombi", "petek", "klima", "çilingir", "boya badana", "mobilya montajı", "nakliye", "halı yıkama", "tadilat"];

const recordingOptions: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000, isMeteringEnabled: true };

function nativeSpeech(): NativeSpeech | null {
  if (Platform.OS === "web" || !requireOptionalNativeModule("ExpoSpeechRecognition")) return null;
  // Modül yalnızca uygulamada varsa yüklenir (Expo Go'da yükleme hata verirdi).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("expo-speech-recognition") as NativeSpeech;
}

function webSpeech(): (new () => WebRecognition) | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => WebRecognition; webkitSpeechRecognition?: new () => WebRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type ErrorKey = "permission" | "silent" | "unavailable" | "long" | "rate" | "network" | "failed";
const ERRORS: Record<FuwiLang, Record<ErrorKey, string>> = {
  tr: {
    permission: "Mikrofon izni gerekiyor. Ayarlar > FUWU > Mikrofon'dan izin verebilirsin.", silent: "Sesini duyamadım. Telefonu biraz yaklaştırıp tekrar dene.",
    unavailable: "Sesli komut sunucuda henüz açılmadı. Şimdilik klavyedeki mikrofon tuşuyla konuşarak yazabilirsin.", long: "Kayıt çok uzun oldu. Kısa bir cümleyle tekrar dene.",
    rate: "Çok sık denendi. Biraz sonra tekrar dene.", network: "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.", failed: "Ses anlaşılamadı. Tekrar dene ya da yazarak anlat.",
  },
  en: {
    permission: "Microphone access is needed. Allow it in Settings > FUWU > Microphone.", silent: "I couldn't hear you. Hold the phone a little closer and try again.",
    unavailable: "Voice input isn't enabled on the server yet. For now, use the microphone key on your keyboard.", long: "The recording was too long. Try again with a short sentence.",
    rate: "Too many attempts. Try again shortly.", network: "Couldn't connect. Check your internet and try again.", failed: "I couldn't understand. Try again or type instead.",
  },
  ar: {
    permission: "يلزم إذن الميكروفون. اسمح به من الإعدادات > FUWU > الميكروفون.", silent: "لم أسمعك. قرّب الهاتف قليلًا وحاول مجددًا.",
    unavailable: "الإدخال الصوتي غير مفعّل على الخادم بعد. استخدم زر الميكروفون في لوحة المفاتيح مؤقتًا.", long: "التسجيل طويل جدًا. حاول بجملة قصيرة.",
    rate: "محاولات كثيرة. حاول بعد قليل.", network: "تعذّر الاتصال. تحقّق من الإنترنت وحاول مجددًا.", failed: "لم أفهم. حاول مجددًا أو اكتب طلبك.",
  },
  ru: {
    permission: "Нужен доступ к микрофону. Разрешите в Настройки > FUWU > Микрофон.", silent: "Не слышу вас. Поднесите телефон ближе и повторите.",
    unavailable: "Голосовой ввод на сервере пока не включён. Пока используйте микрофон на клавиатуре.", long: "Запись слишком длинная. Повторите короткой фразой.",
    rate: "Слишком много попыток. Попробуйте позже.", network: "Нет соединения. Проверьте интернет и повторите.", failed: "Не удалось распознать. Повторите или напишите текстом.",
  },
};

function voiceError(code: string | undefined, lang: FuwiLang = "tr") {
  const text = ERRORS[lang];
  if (code === "not-allowed" || code === "permission") return text.permission;
  if (code === "no-speech" || code === "voice_empty") return text.silent;
  if (code === "voice_unavailable" || code === "not_found") return text.unavailable;
  if (code === "voice_too_long") return text.long;
  if (code === "rate_limit") return text.rate;
  if (code === "network") return text.network;
  if (code === "aborted") return "";
  return text.failed;
}

async function transcribe(uri: string, lang: FuwiLang): Promise<string> {
  const form = new FormData();
  form.append("language", lang);
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    const ext = blob.type.includes("mp4") ? "m4a" : blob.type.split("/")[1]?.split(";")[0] || "webm";
    form.append("audio", blob, `ses.${ext}`);
  } else {
    // React Native FormData dosya biçimi: { uri, name, type }.
    form.append("audio", { uri, name: "ses.m4a", type: "audio/m4a" } as unknown as Blob);
  }
  try {
    const r = await api<{ text?: string }>("/api/ai-assistant/transcribe", { method: "POST", form });
    return r.text?.trim() ?? "";
  } catch (e) {
    throw new Error(e instanceof ApiError ? (e.status === 404 ? "not_found" : e.code) : "unknown");
  }
}

/** Sessizlik izleyici: konuşma başladıktan sonra kısa bir sessizlikte, hiç ses yoksa 6 sn'de, en geç 15 sn'de bitirir. */
function watchSilence(level: () => number | undefined, done: (heard: boolean) => void) {
  const startedAt = Date.now();
  let heard = false;
  let quietSince = startedAt;
  return setInterval(() => {
    const value = level();
    const now = Date.now();
    // Fuwi noktası sesinle büyür (desibel → 0–1; yalnızca anlık seviye).
    if (typeof value === "number") pushVoiceLevel((value + 50) / 45);
    // Ölçüm yoksa (bazı tarayıcılar) kayıt 15 sn ya da dokunuşla biter.
    if (typeof value === "number") {
      if (value > -38) { heard = true; quietSince = now; }
      if ((heard && now - quietSince > SILENCE_MS) || (!heard && now - startedAt > NO_SPEECH_MS)) done(heard);
    } else heard = true;
    if (now - startedAt > MAX_RECORDING_MS) done(heard);
  }, 80);
}

export type Voice = ReturnType<typeof useVoice>;

/** onText: konuşurken ara metin (final=false) ve son metin (final=true). lang: tanıma dili (varsayılan Türkçe). */
export function useVoice(onText: (text: string, final: boolean) => void, lang: FuwiLang = "tr") {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState("");
  const cb = useRef(onText);
  const subs = useRef<Listener[]>([]);
  const web = useRef<WebRecognition | null>(null);
  const meter = useRef<ReturnType<typeof setInterval> | null>(null);
  const recording = useRef(false);
  const recorder = useAudioRecorder(recordingOptions);
  useEffect(() => { cb.current = onText; }, [onText]);
  useEffect(() => () => {
    subs.current.forEach((s) => s.remove());
    web.current?.abort();
    if (meter.current) clearInterval(meter.current);
    if (recording.current) recorder.stop().catch(() => {});
  }, [recorder]);

  // Kayıt yolu: tüm cihazlarda (Expo Go dahil) çalışır.
  const record = async () => {
    const permission = await requestRecordingPermissionsAsync().catch(() => ({ granted: false }));
    if (!permission.granted) { setError(voiceError("permission", lang)); return; }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setError(voiceError(undefined, lang));
      return;
    }
    recording.current = true;
    setListening(true);
    meter.current = watchSilence(() => recorder.getStatus().metering, (heard) => void finish(heard));
  };

  const finish = async (send = true) => {
    if (!recording.current) return;
    recording.current = false;
    if (meter.current) { clearInterval(meter.current); meter.current = null; }
    setListening(false);
    try { await recorder.stop(); } catch { /* zaten durdu */ }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    const uri = recorder.uri;
    if (!send) { setError(voiceError("no-speech", lang)); return; }
    if (!uri) { setError(voiceError(undefined, lang)); return; }
    setTranscribing(true);
    try {
      const text = await transcribe(uri, lang);
      if (text) cb.current(text, true);
      else setError(voiceError("voice_empty", lang));
    } catch (e) {
      setError(voiceError(e instanceof Error ? e.message : undefined, lang));
    } finally {
      setTranscribing(false);
    }
  };

  const start = async () => {
    if (listening || transcribing) return;
    setError("");
    const native = nativeSpeech();
    if (native) {
      const m = native.ExpoSpeechRecognitionModule;
      const permission = await m.requestPermissionsAsync().catch(() => ({ granted: false }));
      if (!permission.granted) { setError(voiceError("permission", lang)); return; }
      subs.current.forEach((s) => s.remove());
      // Tanıma son metni "kesin" diye işaretlemeden biterse (sık görülür) ekranda görünen son metin gönderilir.
      let last = "";
      let delivered = false;
      subs.current = [
        m.addListener("result", (e) => {
          const t = e.results?.[0]?.transcript?.trim();
          if (!t) return;
          if (e.isFinal) { delivered = true; cb.current(t, true); } else { last = t; cb.current(t, false); }
        }),
        // Fuwi noktası sesinle büyür (cihaz seviyesi -2…10).
        m.addListener("volumechange", (e) => { if (typeof e.value === "number") pushVoiceLevel((e.value + 1) / 9); }),
        m.addListener("end", () => { setListening(false); if (!delivered && last) { delivered = true; cb.current(last, true); } }),
        m.addListener("error", (e) => { setListening(false); const msg = voiceError(e.error, lang); if (msg) setError(msg); }),
      ];
      setListening(true);
      // Türkçe hizmet sözlüğü yalnızca Türkçede verilir; başka dili Türkçe sözcüklere çekmesin.
      m.start({ lang: speechCode(lang), interimResults: true, continuous: false, addsPunctuation: true, maxAlternatives: 1, volumeChangeEventOptions: { enabled: true, intervalMillis: 80 }, ...(lang === "tr" ? { contextualStrings: VOCABULARY } : {}), iosTaskHint: "search" });
      return;
    }
    const Ctor = webSpeech();
    if (Ctor) {
      const r = new Ctor();
      r.lang = speechCode(lang); r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
      let finalText = "";
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText += res[0]?.transcript ?? ""; else interim += res[0]?.transcript ?? "";
        }
        const t = `${finalText}${interim}`.trim();
        if (t) { lastInterim = t; pushVoiceLevel(0.5 + Math.random() * 0.4); cb.current(t, false); }
      };
      let lastInterim = "";
      r.onend = () => {
        web.current = null; setListening(false);
        const t = (finalText.trim() || lastInterim).trim();
        if (t) cb.current(t, true);
      };
      r.onerror = (e) => { const msg = voiceError(e.error, lang); if (msg) setError(msg); };
      web.current = r;
      try { r.start(); setListening(true); return; } catch { web.current = null; }
    }
    await record();
  };

  const stop = () => {
    nativeSpeech()?.ExpoSpeechRecognitionModule.stop();
    web.current?.stop();
    if (recording.current) void finish(true);
    else setListening(false);
  };

  return { supported: true, listening, transcribing, error, start, stop };
}
