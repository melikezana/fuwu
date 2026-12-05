"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, Loader2, MapPin, Mic, Phone, ScanFace, Square } from "lucide-react";
import { getUstaState, type UstaState } from "@/app/fuwi/actions";
import { submitProviderApplicationAction } from "@/app/provider-application/actions";
import { LegalNoticeDisclosure } from "@/components/legal/LegalNoticeDisclosure";
import { UstaDocsCard } from "@/components/fuwi/UstaDocsCard";
import type { AssistantMatch } from "@/lib/ai/assistant-match";
import type { FuwiLocale } from "@/lib/ai/locale";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { useDistrictPreference } from "@/lib/app/district-preference";
import { money } from "@/lib/commerce/display";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
import { FUWI_LANGS, FUWI_TEXT, docLabelIn, isRtl, numberIn, reasonIn, slotLabelIn, speechLang, type FuwiText } from "@/lib/fuwi/i18n";
import { useFuwiLocale } from "@/lib/fuwi/locale-preference";
import { useSpeechDictation } from "@/lib/hooks/useSpeechDictation";
import { PROVIDER_APPLICATION_NOTICE } from "@/lib/legal/notices";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { addThisDevice, faceSupported } from "@/lib/trust/passkey-client";
import { sanitizePhone } from "@/lib/validations/phone";

// Fuwi tek giriş, müşteri ve usta için aynı kutu:
// - Müşteri derdini yazar ya da söyler; Fuwi hizmeti bulur, ilçesine hizmet veren ustalardan en yakın saati,
//   puanı ve fiyatı en iyi olanı tek kartta sunar.
// - "Usta olmak istiyorum" diyen kişi başvurusunu aynı sohbette bitirir: meslek ve ilçe, ad ve telefon (SMS kodu),
//   aydınlatma onayı, belgeler (tek seferde; Fuwi türlerine ayırır, çok sayfalıyı tek PDF yapar) ve Face ID.
// - Dil: Türkçe (varsayılan), English, العربية (sağdan sola), Русский. Ses tanıma, yapay zekâ yanıtı ve arayüz aynı dilde.
//   Aydınlatma metni hukuki metin olduğu için Türkçe kalır.

type Option = { id: string; name: string };
type Signed = Extract<UstaState, { signedIn: true }>;
type AnalyzeBody = {
  analysis?: { summary?: string; likelyIssue?: string; urgency?: string; emergencyMessage?: string | null; followUpQuestions?: string[] };
  degraded?: boolean;
  action?: { type?: string; href?: string; label?: string } | null;
  matches?: AssistantMatch[];
  services?: { id: string; name: string; href: string; startingPriceMinor: number | null }[];
};
type Match = AssistantMatch & { when: string };
type Turn =
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "text"; text: string; link?: { href: string; label: string } }
  | { id: number; kind: "emergency"; text: string }
  | { id: number; kind: "result"; title: string; best: Match; others: Match[] }
  | { id: number; kind: "services"; title: string; services: NonNullable<AnalyzeBody["services"]> }
  | { id: number; kind: "ask-district"; purpose: "match" | "usta" }
  | { id: number; kind: "ask-category" }
  | { id: number; kind: "usta-login"; href: string }
  | { id: number; kind: "usta-consent" }
  | { id: number; kind: "usta-docs"; state: Signed }
  | { id: number; kind: "usta-face"; approved: boolean; devices: number };
type NewTurn = Turn extends infer T ? (T extends Turn ? Omit<T, "id"> : never) : never;
type Expect = "name" | "phone" | "code" | null;
type Usta = { category?: Option; district?: Option; name?: string; phone?: string; smsSkipped?: boolean };

const fold = (value: string) => value.toLocaleLowerCase("tr");
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toLocaleUpperCase("tr")).join("");

function smsError(error: { code?: string; status?: number; message?: string }, t: FuwiText) {
  const code = error.code ?? "";
  if (code === "phone_exists" || /already.*registered/i.test(error.message ?? "")) return t.usta.phoneExists;
  if (code.startsWith("over_sms_send_rate_limit") || error.status === 429) return t.usta.smsRate;
  if (code === "otp_expired") return t.usta.otpExpired;
  return "";
}

function LangSwitch({ locale, onChange, label }: { locale: FuwiLocale; onChange: (locale: FuwiLocale) => void; label: string }) {
  return (
    <div className="fuwi-langs" role="group" aria-label={label} dir="ltr">
      {FUWI_LANGS.map(item => (
        <button type="button" key={item.code} lang={item.code} aria-pressed={item.code === locale} title={item.name} onClick={() => onChange(item.code)}>{item.label}<span className="sr-only"> {item.name}</span></button>
      ))}
    </div>
  );
}

export function FuwiEntry({ districts, categories }: { districts: Option[]; categories: Option[] }) {
  const [districtName, setDistrictName] = useDistrictPreference(districts.map(district => district.name));
  const [locale, setLocale] = useFuwiLocale();
  const t = FUWI_TEXT[locale];
  const dir = isRtl(locale) ? "rtl" : "ltr";
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [expect, setExpect] = useState<Expect>(null);
  const usta = useRef<Usta>({});
  const nextId = useRef(1);
  const log = useRef<HTMLDivElement>(null);
  const resumed = useRef(false);
  const chatting = turns.length > 0;

  const push = useCallback((...items: NewTurn[]) => {
    setTurns(current => [...current, ...items.map(item => ({ ...item, id: nextId.current++ }) as Turn)]);
  }, []);
  const drop = useCallback((kind: Turn["kind"]) => setTurns(current => current.filter(turn => turn.kind !== kind)), []);
  const say = useCallback((text: string) => push({ kind: "text", text }), [push]);

  useEffect(() => {
    log.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length]);

  const history = useCallback(() => turns.flatMap(turn =>
    turn.kind === "user" ? [{ role: "user", content: turn.text }] : turn.kind === "text" || turn.kind === "result" || turn.kind === "services" ? [{ role: "assistant", content: turn.kind === "text" ? turn.text : turn.title }] : [],
  ).slice(-6), [turns]);

  // ---- Usta başvurusu: belgeler ve Face ID ----
  const faceStep = useCallback((state: Signed) => {
    push({ kind: "usta-face", approved: state.approved, devices: state.faceDevices });
  }, [push]);

  const docsStep = useCallback((state: Signed) => {
    const missing = state.documents.filter(document => document.required && (document.status === "missing" || document.status === "rejected" || document.status === "expired"));
    if (!missing.length) { say(t.usta.docsDone); faceStep(state); return; }
    say(t.usta.docsAsk(missing.map(document => docLabelIn(locale, document.code, document.label)).join(locale === "ar" ? "، " : ", ")));
    push({ kind: "usta-docs", state });
  }, [faceStep, locale, push, say, t]);

  const startUsta = useCallback(async () => {
    setBusy(true);
    try {
      const state = await getUstaState();
      if (!state.signedIn) {
        say(t.usta.intro);
        push({ kind: "usta-login", href: buildLoginRedirectUrl("/?fuwi=usta") });
        return;
      }
      if (state.application) {
        say(state.approved ? t.usta.approved : t.usta.reviewing);
        docsStep(state);
        return;
      }
      usta.current = {};
      say(t.usta.start);
      push({ kind: "ask-category" });
    } catch {
      say(t.usta.stateFailed);
    } finally {
      setBusy(false);
    }
  }, [docsStep, push, say, t]);

  // Girişten dönen ustanın sohbeti kaldığı yerden sürer (/?fuwi=usta).
  useEffect(() => {
    if (resumed.current || typeof window === "undefined") return;
    resumed.current = true;
    if (new URLSearchParams(window.location.search).get("fuwi") !== "usta") return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(() => { push({ kind: "user", text: t.ustaMessage }); void startUsta(); }, 0);
    return () => window.clearTimeout(timer);
  }, [push, startUsta, t]);

  async function handleUstaAnswer(text: string) {
    if (expect === "name") {
      const name = text.replace(/\s+/g, " ").trim();
      if (name.length < 5 || !name.includes(" ")) { say(t.usta.nameInvalid); return; }
      usta.current.name = name.slice(0, 80);
      say(t.usta.phone);
      setExpect("phone");
      return;
    }
    const db = createSupabaseBrowserClient();
    if (expect === "phone") {
      const phone = sanitizePhone(text);
      if (!/^\+905\d{9}$/.test(phone)) { say(t.usta.phoneInvalid); return; }
      usta.current.phone = phone;
      setBusy(true);
      try {
        const { data: { user } } = db ? await db.auth.getUser() : { data: { user: null } };
        if (user?.phone_confirmed_at && sanitizePhone(user.phone || "") === phone) { setExpect(null); say(t.usta.phoneDone); push({ kind: "usta-consent" }); return; }
        const { error } = db ? await db.auth.updateUser({ phone }) : { error: { code: "sms_send_failed" } as { code?: string; status?: number; message?: string } };
        if (error) {
          const known = smsError(error, t);
          if (known) { say(known); return; }
          // SMS hizmeti çalışmıyorsa başvuru alınır; ekip adayı bu numaradan arayarak doğrular (formdaki kuralla aynı).
          usta.current.smsSkipped = true; setExpect(null);
          say(t.usta.smsDown);
          push({ kind: "usta-consent" });
          return;
        }
        say(t.usta.smsSent);
        setExpect("code");
      } finally { setBusy(false); }
      return;
    }
    if (expect === "code") {
      const token = text.replace(/\D/g, "");
      if (!/^\d{6}$/.test(token) || !usta.current.phone || !db) { say(t.usta.codeInvalid); return; }
      setBusy(true);
      try {
        const { error } = await db.auth.verifyOtp({ phone: usta.current.phone, token, type: "phone_change" });
        if (error) { say(smsError(error, t) || t.usta.codeFailed); return; }
        setExpect(null);
        say(t.usta.verified);
        push({ kind: "usta-consent" });
      } finally { setBusy(false); }
    }
  }

  async function submitApplication() {
    const { category, district, name, phone } = usta.current;
    if (!category || !district || !name || !phone) { say(t.usta.missing); void startUsta(); return; }
    setBusy(true);
    try {
      const result = await submitProviderApplicationAction({
        fullName: name, phone, categoryId: category.id, districtId: district.id, availability: "", experienceYears: "", hasEquipment: "", introduction: "", portfolioUrl: "",
        privacyNoticeVersion: PROVIDER_APPLICATION_NOTICE.version, profileImagePath: "", profileImageUrl: "", verificationDocumentPath: "", verificationDocumentUrl: "",
      });
      if (!result.ok) { say(result.message); return; }
      drop("usta-consent");
      say(usta.current.smsSkipped ? t.usta.submittedCall : t.usta.submitted);
      const state = await getUstaState();
      if (state.signedIn) docsStep(state);
    } catch {
      say(t.usta.submitFailed);
    } finally { setBusy(false); }
  }

  // ---- Müşteri: en iyi usta ----
  const ask = useCallback(async (message: string, district: string) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("message", message);
      form.append("district", district);
      form.append("history", JSON.stringify(history()));
      form.append("locale", locale);
      const response = await fetch("/api/ai-assistant/analyze", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as AnalyzeBody;
      if (!response.ok) { say(response.status === 429 ? t.rate : t.failed); return; }
      // Yapay zekâya ulaşılamayınca kural tabanlı yanıt Türkçe gelir; başka dilde yalnızca eşleşme ve kalıp metinler kullanılır.
      const analysis = body.degraded && locale !== "tr" ? { urgency: body.analysis?.urgency } as NonNullable<AnalyzeBody["analysis"]> : body.analysis ?? {};
      if (analysis.urgency === "emergency") { push({ kind: "emergency", text: analysis.emergencyMessage || t.emergency }); return; }
      if (body.action?.type === "provider_application") { void startUsta(); return; }
      if (body.action?.type === "orders" && body.action.href) { push({ kind: "text", text: t.orders, link: { href: body.action.href, label: t.ordersLink } }); return; }
      if (body.action?.href) { push({ kind: "text", text: analysis.summary || t.followUp, link: { href: body.action.href, label: body.action.label || t.ordersLink } }); return; }
      const now = Date.now();
      const matches = (body.matches ?? []).filter(match => match.slot).map(match => ({ ...match, reasons: match.reasons.map(reason => reasonIn(locale, reason)), when: slotLabelIn(locale, match.slot!.starts_at, now) }));
      const issue = (analysis.likelyIssue || "").replace(/[.\s]+$/, "");
      if (matches.length) push({ kind: "result", title: issue ? `${issue}. ${t.bestReady}` : t.bestReady, best: matches[0], others: matches.slice(1) });
      else if (body.services?.length) push({ kind: "services", title: `${issue || t.services}. ${t.noSlot(district)}`, services: body.services.slice(0, 3) });
      else say(analysis.followUpQuestions?.[0] || analysis.summary || t.followUp);
    } catch {
      say(t.offline);
    } finally {
      setBusy(false);
    }
  }, [history, locale, push, say, startUsta, t]);

  const send = useCallback((raw: string) => {
    const text = raw.replace(/\s+/g, " ").trim().slice(0, 600);
    if (!text || busy) return;
    setDraft("");
    // Kod kişisel bilgidir: sohbette yıldızlı görünür.
    push({ kind: "user", text: expect === "code" ? "••••••" : text });
    if (expect) { void handleUstaAnswer(text); return; }
    if (detectAssistantIntent(text)?.action.type === "provider_application") { void startUsta(); return; }
    if (!districtName) {
      setPending(text);
      push({ kind: "text", text: t.askDistrict }, { kind: "ask-district", purpose: "match" });
      return;
    }
    void ask(text, districtName);
    // handleUstaAnswer her çizimde yeniden oluşur; güncel `expect` ile çağrılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, busy, districtName, expect, push, startUsta, t]);

  const dictation = useSpeechDictation(useCallback((text: string) => send(text), [send]), setDraft, { lang: speechLang(locale), locale });

  function chooseDistrict(option: Option, purpose: "match" | "usta") {
    drop("ask-district");
    push({ kind: "user", text: option.name });
    if (purpose === "usta") {
      usta.current.district = option;
      say(t.usta.name);
      setExpect("name");
      return;
    }
    setDistrictName(option.name);
    if (pending) { const message = pending; setPending(null); void ask(message, option.name); }
  }

  function chooseCategory(option: Option) {
    drop("ask-category");
    usta.current.category = option;
    push({ kind: "user", text: option.name }, { kind: "text", text: t.usta.where }, { kind: "ask-district", purpose: "usta" });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  function reset() {
    setTurns([]); setPending(null); setDraft(""); setExpect(null); usta.current = {};
  }

  const listening = dictation.listening;
  const micLabel = listening ? t.micStop : t.micStart;
  const hint = listening ? t.listening : dictation.transcribing ? t.transcribing : dictation.error || t.hint;
  const placeholders = t.usta.placeholders;

  const composer = (
    <form className="fuwi-composer" onSubmit={submit} role="search" aria-label={t.search}>
      <label className="sr-only" htmlFor="fuwi-input">{expect ? placeholders[expect] : t.input}</label>
      <input id="fuwi-input" dir="auto" value={draft} onChange={event => setDraft(event.target.value)} placeholder={expect ? placeholders[expect] : chatting ? t.placeholderChat : t.placeholderIdle} autoComplete={expect === "code" ? "one-time-code" : expect === "phone" ? "tel" : expect === "name" ? "name" : "off"}
        inputMode={expect === "code" ? "numeric" : expect === "phone" ? "tel" : "text"} enterKeyHint="send" maxLength={600} disabled={busy} />
      {chatting && dictation.supported && !expect && (
        <button type="button" className="fuwi-mini-mic" aria-label={micLabel} aria-pressed={listening} onClick={listening ? dictation.stop : dictation.start} disabled={busy || dictation.transcribing}>
          {listening ? <Square size={16} aria-hidden /> : <Mic size={18} aria-hidden />}
        </button>
      )}
      <button type="submit" className="fuwi-send" aria-label={t.send} disabled={busy || !draft.trim()}><ArrowRight size={20} aria-hidden /></button>
    </form>
  );

  if (!chatting) {
    return (
      <section className="fuwi-entry" aria-labelledby="fuwi-title" lang={locale} dir={dir}>
        <LangSwitch locale={locale} onChange={setLocale} label={t.language} />
        <div className="fuwi-stage">
          <h1 id="fuwi-title">{t.title}</h1>
          {dictation.supported ? (
            <button type="button" className="fuwi-mic" data-listening={listening || undefined} aria-label={micLabel} aria-pressed={listening} onClick={listening ? dictation.stop : dictation.start} disabled={dictation.transcribing}>
              {dictation.transcribing ? <Loader2 className="fuwi-spin" size={52} aria-hidden /> : listening ? <Square size={44} aria-hidden /> : <Mic size={56} strokeWidth={1.8} aria-hidden />}
            </button>
          ) : null}
          <p className="fuwi-hint" aria-live="polite">{listening && draft ? `“${draft}”` : dictation.supported ? hint : t.noVoice}</p>
        </div>
        <div className="fuwi-dock">
          {composer}
          <div className="fuwi-chips">
            {t.quick.map(item => <button type="button" key={item.label} onClick={() => send(item.message)}>{item.label}</button>)}
            <button type="button" className="is-usta" onClick={() => send(t.ustaMessage)}>{t.ustaChip}</button>
          </div>
          {districtName ? <p className="fuwi-place"><MapPin size={14} aria-hidden /> {districtName}</p> : null}
        </div>
      </section>
    );
  }

  return (
    <section className="fuwi-entry is-chat" aria-label={t.chat} lang={locale} dir={dir}>
      <div className="fuwi-chat-head">
        <button type="button" className="fuwi-back" onClick={reset} aria-label={t.restart}><ArrowLeft size={20} aria-hidden /></button>
        <strong>Fuwi</strong>
        {districtName ? <span className="fuwi-place"><MapPin size={14} aria-hidden /> {districtName}</span> : <span />}
      </div>
      <div className="fuwi-log" ref={log} role="log" aria-live="polite" aria-busy={busy}>
        {turns.map(turn => (
          <TurnView key={turn.id} turn={turn} districts={districts} categories={categories} busy={busy} t={t} locale={locale}
            onDistrict={chooseDistrict} onCategory={chooseCategory} onConsent={() => void submitApplication()}
            onDocsSent={async () => { drop("usta-docs"); say(t.usta.docsSent); const state = await getUstaState(); if (state.signedIn) faceStep(state); }} />
        ))}
        {busy && <p className="fuwi-typing"><Loader2 className="fuwi-spin" size={16} aria-hidden /> {t.thinking}</p>}
        {listening && <p className="fuwi-typing"><Mic size={16} aria-hidden /> {draft ? `“${draft}”` : t.listeningShort}</p>}
      </div>
      {composer}
    </section>
  );
}

function FaceCard({ approved, devices, t }: { approved: boolean; devices: number; t: FuwiText["face"] }) {
  const [state, setState] = useState<"idle" | "working" | "done" | "error">(devices > 0 ? "done" : "idle");
  const [note, setNote] = useState("");
  async function add() {
    setState("working"); setNote("");
    try {
      if (!(await faceSupported())) { setState("error"); setNote(t.unsupported); return; }
      await addThisDevice("Telefonum");
      setState("done");
    } catch {
      setState("error"); setNote(t.failed);
    }
  }
  return (
    <div className="fuwi-card">
      <div className="fuwi-card-top"><span className="fuwi-avatar"><ScanFace size={26} aria-hidden /></span><div><strong>Face ID</strong><span>{t.subtitle}</span></div></div>
      {state === "done" ? <p className="fuwi-ok"><Check size={18} aria-hidden /> {t.ready}</p>
        : approved ? <>
          <p className="fuwi-card-note">{t.explain}</p>
          {note ? <p className="fuwi-doc-note" role="alert">{note}</p> : null}
          <button type="button" className="fuwi-primary" onClick={() => void add()} disabled={state === "working"}>{state === "working" ? t.waiting : t.add}</button>
        </>
        : <p className="fuwi-card-note">{t.pending}</p>}
    </div>
  );
}

function TurnView({ turn, districts, categories, busy, t, locale, onDistrict, onCategory, onConsent, onDocsSent }: {
  turn: Turn; districts: Option[]; categories: Option[]; busy: boolean; t: FuwiText; locale: FuwiLocale;
  onDistrict: (option: Option, purpose: "match" | "usta") => void; onCategory: (option: Option) => void; onConsent: () => void; onDocsSent: () => void;
}) {
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState("");
  switch (turn.kind) {
    case "user":
      return <p className="fuwi-bubble is-user" dir="auto">{turn.text}</p>;
    case "text":
      return <div className="fuwi-line"><p dir="auto">{turn.text}</p>{turn.link && <Link className="fuwi-link" href={turn.link.href}>{turn.link.label} <ArrowRight size={16} aria-hidden /></Link>}</div>;
    case "emergency":
      return <div className="fuwi-emergency" role="alert"><p>{turn.text}</p><a href="tel:112"><Phone size={18} aria-hidden /> {t.call112}</a></div>;
    case "usta-login":
      return <Link className="fuwi-primary" href={turn.href}>{t.usta.login}</Link>;
    case "usta-consent":
      return (
        <div className="fuwi-consent">
          <LegalNoticeDisclosure notice={PROVIDER_APPLICATION_NOTICE} summary={t.usta.consent} />
          <button type="button" className="fuwi-primary" onClick={onConsent} disabled={busy}>{t.usta.consentButton}</button>
        </div>
      );
    case "usta-docs":
      return <UstaDocsCard documents={turn.state.documents.map(document => ({ ...document, label: docLabelIn(locale, document.code, document.label) }))} text={t.docs} onSent={() => onDocsSent()} />;
    case "usta-face":
      return <FaceCard approved={turn.approved} devices={turn.devices} t={t.face} />;
    case "ask-category":
      // Meslek listesi okunamazsa başvuru formu doğrudan açılır (form kendi listesini yeniden yükler).
      if (!categories.length) return <Link className="fuwi-primary" href="/provider-application">{t.usta.form}</Link>;
      return <div className="fuwi-options">{categories.map(option => <button type="button" key={option.id} onClick={() => onCategory(option)}>{option.name}</button>)}</div>;
    case "ask-district": {
      const needle = fold(filter.trim());
      const list = needle ? districts.filter(option => fold(option.name).includes(needle)) : districts.slice(0, 8);
      return (
        <div className="fuwi-options">
          {list.slice(0, 12).map(option => <button type="button" key={option.id} onClick={() => onDistrict(option, turn.purpose)}>{option.name}</button>)}
          <label className="fuwi-filter"><span className="sr-only">{t.districtSearch}</span><input value={filter} onChange={event => setFilter(event.target.value)} placeholder={t.districtSearch} /></label>
        </div>
      );
    }
    case "services":
      return (
        <div className="fuwi-line">
          <p>{turn.title}</p>
          <div className="fuwi-rows">{turn.services.map(service => <Link key={service.id} href={service.href}><span>{service.name}</span>{service.startingPriceMinor ? <small>{t.priceFrom(money(service.startingPriceMinor))}</small> : null}<ArrowRight size={16} aria-hidden /></Link>)}</div>
        </div>
      );
    case "result": {
      const best = turn.best;
      const change = best.bookingHref.replace(/([?&])slot=[^&]*&?/, "$1").replace(/[?&]$/, "");
      return (
        <div className="fuwi-result">
          <h2>{turn.title}</h2>
          <article className="fuwi-card" aria-label={t.suggested(best.providerName)}>
            <div className="fuwi-card-top">
              {best.profileImageUrl ? <span className="fuwi-avatar" style={{ backgroundImage: `url(${JSON.stringify(best.profileImageUrl)})` }} aria-hidden /> : <span className="fuwi-avatar" aria-hidden>{initials(best.providerName)}</span>}
              <div><Link className="fuwi-provider-link" href={`/providers/${best.providerId}`}>{best.providerName}</Link><span>{[best.variantName || best.serviceName, best.rating ? `★ ${numberIn(locale, best.rating)}` : null].filter(Boolean).join(" · ")}</span></div>
            </div>
            {best.reasons.length ? <p className="fuwi-reasons">{best.reasons.join(" · ")}</p> : null}
            <dl className="fuwi-facts">
              <div><dt className="sr-only">{t.time}</dt><dd><Clock3 size={18} aria-hidden /> {best.when}</dd><Link href={change}>{t.change}</Link></div>
              <div><dt className="sr-only">{t.price}</dt><dd>{money(best.priceMinor)}</dd><span>{t.payNote}</span></div>
            </dl>
            <Link className="fuwi-primary" href={best.bookingHref}>{t.confirm}</Link>
          </article>
          {turn.others.length > 0 && (
            <div className="fuwi-more">
              <button type="button" aria-expanded={more} onClick={() => setMore(value => !value)}>{t.more(turn.others.length)} <ChevronDown size={18} aria-hidden /></button>
              {more && <div className="fuwi-rows">{turn.others.map(match => <Link key={match.offerId} href={match.bookingHref}><span>{match.providerName}<small>{match.when}{match.rating ? ` · ★ ${numberIn(locale, match.rating)}` : ""}</small></span><small>{money(match.priceMinor)}</small><ArrowRight size={16} aria-hidden /></Link>)}</div>}
            </div>
          )}
        </div>
      );
    }
  }
}
