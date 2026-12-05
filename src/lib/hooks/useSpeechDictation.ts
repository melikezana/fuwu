"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useHydrated } from "@/lib/useHydrated";

/**
 * Türkçe sesli komut.
 *
 * 1. Tarayıcının kendi konuşma tanıması varsa (Chrome, Safari) o kullanılır: ses FUWU'ya gelmez,
 *    konuşurken metin canlı olarak yazılır (onInterim). Kısa duraklamalarda kesilmez: son sözcükten
 *    1,8 sn sonra (en fazla 20 sn) biter ve onFinalText çağrılır. Tarayıcı son metni "kesin" diye
 *    işaretlemeden kapanırsa (iPhone Safari, Android'de sık) ekranda görünen metin gönderilir.
 *    Tarayıcının tanıma hizmeti çalışmazsa (ağ, izin politikası) kendiliğinden kayda geçilir.
 * 2. Yoksa (Instagram/Facebook uygulama içi tarayıcısı, Firefox) en fazla 15 sn'lik kısa bir kayıt
 *    alınır ve /api/ai-assistant/transcribe ile yazıya dökülür. Ses ve metin saklanmaz.
 *    Sessizlik algılanınca kayıt kendiliğinden biter.
 */

type RecognitionResult = { readonly isFinal: boolean; readonly 0: { readonly transcript: string } };
type RecognitionEvent = { readonly resultIndex: number; readonly results: { readonly length: number; readonly [index: number]: RecognitionResult } };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  abort: () => void;
  start: () => void;
  stop: () => void;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
};
type RecognitionConstructor = new () => Recognition;

const MAX_RECORDING_MS = 15_000;
const RECOGNITION_SILENCE_MS = 1_800;
const RECOGNITION_MAX_MS = 20_000;
// Tarayıcı tanıması bu hatalarda çalışamaz; kayıt + sunucu yazıya dökme ile devam edilir.
const FALLBACK_ERRORS = new Set(["network", "service-not-allowed", "language-not-supported", "audio-capture"]);
const SILENCE_MS = 1_400;
const NO_SPEECH_MS = 6_000;

function getConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function canRecord() {
  return typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

export function dictationErrorMessage(code: string | undefined) {
  if (code === "not-allowed" || code === "service-not-allowed" || code === "NotAllowedError") return "Mikrofon izni verilmedi. Tarayıcı ayarlarından izin verebilir ya da yazarak anlatabilirsin.";
  if (code === "no-speech" || code === "voice_empty") return "Ses algılanmadı. Mikrofona biraz daha yakın konuşup tekrar dene.";
  if (code === "voice_unavailable") return "Sesli komut bu tarayıcıda henüz açık değil. Yazarak anlatabilirsin.";
  if (code === "voice_too_long") return "Kayıt çok uzun oldu. Kısa bir cümleyle tekrar dene.";
  if (code === "rate_limit") return "Çok sık denendi. Biraz sonra tekrar dene.";
  if (code === "aborted") return null;
  return "Sesle yazma şu anda çalışmadı. Yazarak anlatabilirsin.";
}

export function useSpeechDictation(onFinalText: (text: string) => void, onInterim?: (text: string) => void) {
  // Sunucu çıktısıyla aynı kalması için destek bilgisi yalnızca tarayıcıda, hydration sonrasında okunur.
  const hydrated = useHydrated();
  const supported = hydrated && Boolean(getConstructor() || canRecord());
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const recorderRef = useRef<{ stop: () => void; cancel: () => void } | null>(null);
  const onFinalRef = useRef(onFinalText);
  const onInterimRef = useRef(onInterim);

  useEffect(() => { onFinalRef.current = onFinalText; onInterimRef.current = onInterim; }, [onFinalText, onInterim]);
  useEffect(() => () => { recognitionRef.current?.abort(); recorderRef.current?.cancel(); }, []);

  const stop = useCallback(() => { recognitionRef.current?.stop(); recorderRef.current?.stop(); }, []);

  const record = useCallback(async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      setError(dictationErrorMessage(e instanceof DOMException ? e.name : undefined));
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg"].find(t => MediaRecorder.isTypeSupported?.(t));
    const recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48_000 } : undefined);
    const chunks: Blob[] = [];
    let cancelled = false;
    // Sessizlik algılama: konuşma başladıktan sonra 1,4 sn sessizlik olursa kayıt biter.
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const startedAt = Date.now();
    let heard = false;
    let quietSince = Date.now();
    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let peak = 0;
      for (const s of samples) peak = Math.max(peak, Math.abs(s - 128));
      const now = Date.now();
      if (peak > 14) { heard = true; quietSince = now; }
      if ((heard && now - quietSince > SILENCE_MS) || (!heard && now - startedAt > NO_SPEECH_MS) || now - startedAt > MAX_RECORDING_MS) finish();
    }, 120);
    function cleanup() {
      window.clearInterval(timer);
      stream.getTracks().forEach(track => track.stop());
      void context.close().catch(() => {});
      recorderRef.current = null;
      setListening(false);
    }
    function finish() { if (recorder.state !== "inactive") recorder.stop(); }
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = async () => {
      cleanup();
      if (cancelled) return;
      if (!heard) { setError(dictationErrorMessage("no-speech")); return; }
      const blob = new Blob(chunks, { type: (recorder.mimeType || type || "audio/webm").split(";")[0] });
      const form = new FormData();
      form.append("audio", blob, `ses.${blob.type.includes("mp4") ? "m4a" : blob.type.split("/")[1] || "webm"}`);
      setTranscribing(true);
      try {
        const response = await fetch("/api/ai-assistant/transcribe", { method: "POST", body: form });
        const data = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
        if (!response.ok || !data.text) setError(dictationErrorMessage(data.error));
        else onFinalRef.current(data.text);
      } catch {
        setError(dictationErrorMessage(undefined));
      } finally {
        setTranscribing(false);
      }
    };
    recorderRef.current = { stop: finish, cancel: () => { cancelled = true; finish(); } };
    recorder.start(250);
    setListening(true);
  }, []);

  const start = useCallback(() => {
    if (recognitionRef.current || recorderRef.current || transcribing) return;
    setError(null);
    const Constructor = getConstructor();
    if (!Constructor) { void record(); return; }
    const recognition = new Constructor();
    recognition.lang = "tr-TR";
    // Sürekli dinle; bitişi biz yönetiriz: kısa duraklamada cümle bölünmesin.
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    let finalText = "";
    let interimText = "";
    let fallback = false;
    let silence: number | undefined;
    const hardStop = window.setTimeout(() => recognition.stop(), RECOGNITION_MAX_MS);
    const armSilence = () => { window.clearTimeout(silence); silence = window.setTimeout(() => recognition.stop(), RECOGNITION_SILENCE_MS); };
    recognition.onresult = event => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        if (event.results[index].isFinal) finalText += `${event.results[index][0].transcript} `;
        else interim += event.results[index][0].transcript;
      }
      interimText = interim;
      onInterimRef.current?.(`${finalText}${interim}`.replace(/\s+/g, " ").trim());
      armSilence();
    };
    recognition.onerror = event => {
      if (event.error && FALLBACK_ERRORS.has(event.error) && canRecord() && !finalText && !interimText) { fallback = true; return; }
      setError(dictationErrorMessage(event.error));
    };
    recognition.onend = () => {
      window.clearTimeout(silence);
      window.clearTimeout(hardStop);
      recognitionRef.current = null;
      setListening(false);
      if (fallback) { void record(); return; }
      // Kesinleşmemiş son parça da kullanıcının ekranda gördüğü metindir: kaybolmasın.
      const text = `${finalText}${interimText}`.replace(/\s+/g, " ").trim();
      if (text) onFinalRef.current(text);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      // Hiç konuşulmazsa 7 sn sonra kapan (tarayıcıların "no-speech" süresiyle uyumlu).
      silence = window.setTimeout(() => recognition.stop(), 7_000);
    } catch {
      window.clearTimeout(hardStop);
      recognitionRef.current = null;
      // Bazı uygulama içi tarayıcılar tanımayı tanımlayıp çalıştırmaz: kayda geç.
      if (canRecord()) void record();
      else setError(dictationErrorMessage(undefined));
    }
  }, [record, transcribing]);

  return { error, listening, start, stop, supported, transcribing };
}
