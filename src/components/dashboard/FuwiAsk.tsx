"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Mic, Send, Square } from "lucide-react";
import { commerceError } from "@/lib/commerce/display";
import { useHydrated } from "@/lib/useHydrated";
import { ASSISTANT_MAX_CHARS, assistantExamples, type AssistantAnswer } from "@/lib/providers/assistant";
import { dayLabel } from "@/lib/providers/time-off";
import { useSpeechDictation } from "@/lib/hooks/useSpeechDictation";

/**
 * Sekreter kartının altındaki soru kutusu: usta ya da müşteri yazar ya da söyler, Fuwi kendi kayıtlarından cevaplar.
 * İki asistan ayrıdır: uç ve örnekler çağıran karttan gelir. Mikrofon yalnızca dokununca açılır; ses saklanmaz.
 */
export function FuwiAsk({ endpoint = "/api/provider/assistant", examples = assistantExamples, placeholder = "Bugün kaç işim var?" }: { endpoint?: string; examples?: string[]; placeholder?: string }) {
  const ready = useHydrated();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const inFlight = useRef(false);
  const askRef = useRef<(question: string) => void>(() => {});
  // Söylenen cümle kutuda görünür ve bitince kendiliğinden sorulur.
  const dictation = useSpeechDictation(spoken => askRef.current(spoken.slice(0, ASSISTANT_MAX_CHARS)), interim => setText(interim.slice(0, ASSISTANT_MAX_CHARS)));

  async function ask(question: string) {
    const value = question.trim();
    if (!ready || inFlight.current || value.length < 2) return;
    inFlight.current = true; setBusy(true); setError(""); setSaved(""); setAsked(value);
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: value }) });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.answer) { setAnswer(null); setError(typeof data?.message === "string" ? data.message : commerceError(typeof data?.error === "string" ? data.error : "")); }
      else { setAnswer(data.answer as AssistantAnswer); setText(""); }
    } catch {
      setAnswer(null); setError("Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.");
    } finally {
      inFlight.current = false; setBusy(false);
    }
  }

  useEffect(() => { askRef.current = question => void ask(question); });

  // Taslak yalnızca ustanın açık onayıyla kaydedilir; sunucu günleri yeniden doğrular. Çift dokunuş tek istek gönderir.
  async function confirm() {
    const draft = answer?.draft;
    if (!ready || inFlight.current || !draft) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const response = await fetch("/api/provider/assistant/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: draft.action, days: draft.days }) });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) setError(typeof data?.message === "string" ? data.message : commerceError(typeof data?.error === "string" ? data.error : ""));
      else { setSaved(`${draft.days.map(dayLabel).join(", ")} izinli olarak kaydedildi. Bu günlere yeni randevu alınmayacak.`); setAnswer(null); }
    } catch {
      setError("Bağlantı kurulamadı; izin kaydedilmedi. İnternetini kontrol edip tekrar dene.");
    } finally {
      inFlight.current = false; setBusy(false);
    }
  }

  return (
    <div className="fuwi-ask">
      <form onSubmit={event => { event.preventDefault(); void ask(text); }}>
        <label className="commerce-field" htmlFor="fuwi-ask-input">Fuwi&apos;ye sor
          <span className="fuwi-ask-row">
            <input id="fuwi-ask-input" value={text} onChange={event => setText(event.target.value)} maxLength={ASSISTANT_MAX_CHARS} placeholder={dictation.listening ? "Dinliyorum…" : placeholder} autoComplete="off" enterKeyHint="send" />
            {dictation.supported && <button className="commerce-secondary" type="button" disabled={!ready || busy || dictation.transcribing} aria-label={dictation.listening ? "Dinlemeyi durdur" : "Sesle sor"} onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}>{dictation.listening ? <Square size={18} aria-hidden /> : <Mic size={18} aria-hidden />}</button>}
            <button className="commerce-button" type="submit" disabled={!ready || busy || text.trim().length < 2} aria-label="Soruyu gönder"><Send size={18} aria-hidden /></button>
          </span>
        </label>
      </form>
      <div className="fuwi-ask-examples">
        {examples.map(example => <button className="commerce-secondary" type="button" key={example} disabled={!ready || busy} onClick={() => void ask(example)}>{example}</button>)}
      </div>
      <div aria-live="polite">
        {busy && <p className="commerce-help">Kayıtlarına bakıyorum…</p>}
        {error && <p className="commerce-error" role="alert">{error}</p>}
        {dictation.error && <p className="commerce-error" role="alert">{dictation.error}</p>}
        <span className="sr-only">{dictation.listening ? "Mikrofon açık, dinleniyor." : ""}</span>
        {saved && !busy && <p className="commerce-notice" role="status">{saved}</p>}
        {answer && !busy && (
          <div className="fuwi-ask-answer">
            <p className="commerce-help">{asked}</p>
            <p>{answer.text}</p>
            {answer.items.length > 0 && <ul>{answer.items.map(item => <li key={item.href + item.text}><Link href={item.href}>{item.text}</Link></li>)}</ul>}
            {answer.draft && (
              <div className="fuwi-ask-examples">
                <button className="commerce-button" type="button" disabled={!ready || busy} onClick={() => void confirm()}>{answer.draft.confirmLabel}</button>
                <button className="commerce-secondary" type="button" disabled={busy} onClick={() => setAnswer(null)}>Vazgeç</button>
              </div>
            )}
            {answer.link && <Link className="commerce-secondary" href={answer.link.href}>{answer.link.label} <ArrowRight size={17} aria-hidden /></Link>}
          </div>
        )}
      </div>
    </div>
  );
}
