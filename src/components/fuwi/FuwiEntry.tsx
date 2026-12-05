"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, Loader2, MapPin, Mic, Phone, ScanFace, Square } from "lucide-react";
import { getUstaState, type UstaState } from "@/app/fuwi/actions";
import { submitProviderApplicationAction } from "@/app/provider-application/actions";
import { LegalNoticeDisclosure } from "@/components/legal/LegalNoticeDisclosure";
import { UstaDocsCard } from "@/components/fuwi/UstaDocsCard";
import { slotLabel, type AssistantMatch } from "@/lib/ai/assistant-match";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { useDistrictPreference } from "@/lib/app/district-preference";
import { money } from "@/lib/commerce/display";
import { buildLoginRedirectUrl } from "@/lib/constants/navigation";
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

type Option = { id: string; name: string };
type Signed = Extract<UstaState, { signedIn: true }>;
type AnalyzeBody = {
  analysis?: { summary?: string; likelyIssue?: string; urgency?: string; emergencyMessage?: string | null; followUpQuestions?: string[] };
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

const quick = [
  { label: "Tesisat", message: "Tesisatta sorun var, usta lazım" },
  { label: "Temizlik", message: "Ev temizliği istiyorum" },
] as const;
const placeholders: Record<Exclude<Expect, null>, string> = { name: "Adın soyadın", phone: "05XX XXX XX XX", code: "6 haneli kod" };

const fold = (value: string) => value.toLocaleLowerCase("tr");
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toLocaleUpperCase("tr")).join("");

function smsError(error: { code?: string; status?: number; message?: string }) {
  const code = error.code ?? "";
  if (code === "phone_exists" || /already.*registered/i.test(error.message ?? "")) return "Bu numara başka bir FUWU hesabına bağlı. O hesapla giriş yap ya da destek ekibine yaz.";
  if (code.startsWith("over_sms_send_rate_limit") || error.status === 429) return "Çok sık kod istendi. Bir dakika sonra tekrar dene.";
  if (code === "otp_expired") return "Kodun süresi doldu. Numaranı yeniden yaz, yeni kod göndereyim.";
  return "";
}

export function FuwiEntry({ districts, categories }: { districts: Option[]; categories: Option[] }) {
  const [districtName, setDistrictName] = useDistrictPreference(districts.map(district => district.name));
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
    if (!missing.length) { say("Gerekli belgelerin tamam. Son adım Face ID."); faceStep(state); return; }
    say(`Şimdi belgeler: ${missing.map(document => document.label).join(", ")}. Hepsini tek seferde at ya da fotoğrafını çek; ben türlerine ayırıp düzenler, başvuruna eklerim.`);
    push({ kind: "usta-docs", state });
  }, [faceStep, push, say]);

  const startUsta = useCallback(async () => {
    setBusy(true);
    try {
      const state = await getUstaState();
      if (!state.signedIn) {
        say("Başvurunu baştan sona burada bitiriyoruz: bilgilerin, belgelerin ve Face ID. Önce telefonunla giriş yapalım; sonra kaldığın yerden devam ederiz.");
        push({ kind: "usta-login", href: buildLoginRedirectUrl("/?fuwi=usta") });
        return;
      }
      if (state.application) {
        say(state.approved ? "Başvurun onaylandı, hoş geldin!" : "Başvurun elimizde, ekibimiz inceliyor.");
        docsStep(state);
        return;
      }
      usta.current = {};
      say("Harika! Üç adımda bitiriyoruz: bilgilerin, belgelerin, Face ID. Hangi işi yapıyorsun?");
      push({ kind: "ask-category" });
    } catch {
      say("Başvuru bilgilerine şu an ulaşamadım. Biraz sonra tekrar dene.");
    } finally {
      setBusy(false);
    }
  }, [docsStep, push, say]);

  // Girişten dönen ustanın sohbeti kaldığı yerden sürer (/?fuwi=usta).
  useEffect(() => {
    if (resumed.current || typeof window === "undefined") return;
    resumed.current = true;
    if (new URLSearchParams(window.location.search).get("fuwi") !== "usta") return;
    window.history.replaceState(null, "", window.location.pathname);
    const timer = window.setTimeout(() => { push({ kind: "user", text: "Usta olmak istiyorum" }); void startUsta(); }, 0);
    return () => window.clearTimeout(timer);
  }, [push, startUsta]);

  async function handleUstaAnswer(text: string) {
    if (expect === "name") {
      const name = text.replace(/\s+/g, " ").trim();
      if (name.length < 5 || !name.includes(" ")) { say("Adını ve soyadını birlikte yaz (örn. Ahmet Yılmaz)."); return; }
      usta.current.name = name.slice(0, 80);
      say("Cep telefonun?");
      setExpect("phone");
      return;
    }
    const db = createSupabaseBrowserClient();
    if (expect === "phone") {
      const phone = sanitizePhone(text);
      if (!/^\+905\d{9}$/.test(phone)) { say("05XX XXX XX XX biçiminde cep telefonunu yaz."); return; }
      usta.current.phone = phone;
      setBusy(true);
      try {
        const { data: { user } } = db ? await db.auth.getUser() : { data: { user: null } };
        if (user?.phone_confirmed_at && sanitizePhone(user.phone || "") === phone) { setExpect(null); say("Telefonun zaten doğrulanmış."); push({ kind: "usta-consent" }); return; }
        const { error } = db ? await db.auth.updateUser({ phone }) : { error: { code: "sms_send_failed" } as { code?: string; status?: number; message?: string } };
        if (error) {
          const known = smsError(error);
          if (known) { say(known); return; }
          // SMS hizmeti çalışmıyorsa başvuru alınır; ekip adayı bu numaradan arayarak doğrular (formdaki kuralla aynı).
          usta.current.smsSkipped = true; setExpect(null);
          say("SMS şu an gönderilemiyor. Başvurunu yine de alıyorum; ekibimiz seni bu numaradan arayarak doğrulayacak.");
          push({ kind: "usta-consent" });
          return;
        }
        say("Telefonuna 6 haneli bir kod gönderdim. Kodu yazar mısın?");
        setExpect("code");
      } finally { setBusy(false); }
      return;
    }
    if (expect === "code") {
      const token = text.replace(/\D/g, "");
      if (!/^\d{6}$/.test(token) || !usta.current.phone || !db) { say("Telefonuna gelen 6 haneli kodu yaz."); return; }
      setBusy(true);
      try {
        const { error } = await db.auth.verifyOtp({ phone: usta.current.phone, token, type: "phone_change" });
        if (error) { say(smsError(error) || "Kod doğrulanamadı. Kodu kontrol edip yeniden yaz."); return; }
        setExpect(null);
        say("Telefonun doğrulandı.");
        push({ kind: "usta-consent" });
      } finally { setBusy(false); }
    }
  }

  async function submitApplication() {
    const { category, district, name, phone } = usta.current;
    if (!category || !district || !name || !phone) { say("Bir bilgi eksik kaldı. Baştan alalım."); void startUsta(); return; }
    setBusy(true);
    try {
      const result = await submitProviderApplicationAction({
        fullName: name, phone, categoryId: category.id, districtId: district.id, availability: "", experienceYears: "", hasEquipment: "", introduction: "", portfolioUrl: "",
        privacyNoticeVersion: PROVIDER_APPLICATION_NOTICE.version, profileImagePath: "", profileImageUrl: "", verificationDocumentPath: "", verificationDocumentUrl: "",
      });
      if (!result.ok) { say(result.message); return; }
      drop("usta-consent");
      say(usta.current.smsSkipped ? "Başvurun alındı. Ekibimiz seni arayarak telefonunu doğrulayacak." : "Başvurun alındı.");
      const state = await getUstaState();
      if (state.signedIn) docsStep(state);
    } catch {
      say("Başvuru gönderilemedi. Biraz sonra tekrar dene.");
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
      const response = await fetch("/api/ai-assistant/analyze", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as AnalyzeBody;
      if (!response.ok) { say(response.status === 429 ? "Çok hızlı oldu. Birkaç saniye sonra tekrar dene." : "Şu an yanıt veremedim. Bir kez daha dener misin?"); return; }
      const analysis = body.analysis ?? {};
      if (analysis.urgency === "emergency") { push({ kind: "emergency", text: analysis.emergencyMessage || "Bu acil bir durum olabilir. Önce güvenliğini sağla ve 112'yi ara." }); return; }
      if (body.action?.type === "provider_application") { void startUsta(); return; }
      if (body.action?.href) { push({ kind: "text", text: analysis.summary || "Buradan devam edebilirsin.", link: { href: body.action.href, label: body.action.label || "Aç" } }); return; }
      const now = Date.now();
      const matches = (body.matches ?? []).filter(match => match.slot).map(match => ({ ...match, when: slotLabel(match.slot!.starts_at, now) }));
      const issue = (analysis.likelyIssue || "").replace(/[.\s]+$/, "");
      if (matches.length) push({ kind: "result", title: issue ? `${issue}. En iyisi hazır.` : "En iyisi hazır.", best: matches[0], others: matches.slice(1) });
      else if (body.services?.length) push({ kind: "services", title: `${issue || "Uygun hizmetler"}. ${district} için şu an boş saat bulamadım; hizmeti açıp başka gün seçebilirsin.`, services: body.services.slice(0, 3) });
      else say(analysis.followUpQuestions?.[0] || analysis.summary || "Biraz daha anlatır mısın? Ne oldu, nerede?");
    } catch {
      say("Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.");
    } finally {
      setBusy(false);
    }
  }, [history, push, say, startUsta]);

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
      push({ kind: "text", text: "Hangi ilçedesin? Sana en yakın ustayı bulayım." }, { kind: "ask-district", purpose: "match" });
      return;
    }
    void ask(text, districtName);
    // handleUstaAnswer her çizimde yeniden oluşur; güncel `expect` ile çağrılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, busy, districtName, expect, push, startUsta]);

  const dictation = useSpeechDictation(useCallback((text: string) => send(text), [send]), setDraft);

  function chooseDistrict(option: Option, purpose: "match" | "usta") {
    drop("ask-district");
    push({ kind: "user", text: option.name });
    if (purpose === "usta") {
      usta.current.district = option;
      say("Adın soyadın?");
      setExpect("name");
      return;
    }
    setDistrictName(option.name);
    if (pending) { const message = pending; setPending(null); void ask(message, option.name); }
  }

  function chooseCategory(option: Option) {
    drop("ask-category");
    usta.current.category = option;
    push({ kind: "user", text: option.name }, { kind: "text", text: "Hangi ilçede çalışıyorsun?" }, { kind: "ask-district", purpose: "usta" });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  function reset() {
    setTurns([]); setPending(null); setDraft(""); setExpect(null); usta.current = {};
  }

  const listening = dictation.listening;
  const micLabel = listening ? "Dinlemeyi durdur" : "Konuşarak anlat";
  const hint = listening ? "Dinliyorum… Bitince bekle, kendim gönderirim." : dictation.transcribing ? "Yazıya çevriliyor…" : dictation.error || "Dokun ve söyle";

  const composer = (
    <form className="fuwi-composer" onSubmit={submit} role="search" aria-label="Fuwi'ye sor">
      <label className="sr-only" htmlFor="fuwi-input">{expect ? placeholders[expect] : "Ne lazım?"}</label>
      <input id="fuwi-input" value={draft} onChange={event => setDraft(event.target.value)} placeholder={expect ? placeholders[expect] : chatting ? "Yaz ya da konuş…" : "ya da yaz…"} autoComplete={expect === "code" ? "one-time-code" : expect === "phone" ? "tel" : expect === "name" ? "name" : "off"}
        inputMode={expect === "code" ? "numeric" : expect === "phone" ? "tel" : "text"} enterKeyHint="send" maxLength={600} disabled={busy} />
      {chatting && dictation.supported && !expect && (
        <button type="button" className="fuwi-mini-mic" aria-label={micLabel} aria-pressed={listening} onClick={listening ? dictation.stop : dictation.start} disabled={busy || dictation.transcribing}>
          {listening ? <Square size={16} aria-hidden /> : <Mic size={18} aria-hidden />}
        </button>
      )}
      <button type="submit" className="fuwi-send" aria-label="Gönder" disabled={busy || !draft.trim()}><ArrowRight size={20} aria-hidden /></button>
    </form>
  );

  if (!chatting) {
    return (
      <section className="fuwi-entry" aria-labelledby="fuwi-title">
        <div className="fuwi-stage">
          <h1 id="fuwi-title">Ne lazım?</h1>
          {dictation.supported ? (
            <button type="button" className="fuwi-mic" data-listening={listening || undefined} aria-label={micLabel} aria-pressed={listening} onClick={listening ? dictation.stop : dictation.start} disabled={dictation.transcribing}>
              {dictation.transcribing ? <Loader2 className="fuwi-spin" size={52} aria-hidden /> : listening ? <Square size={44} aria-hidden /> : <Mic size={56} strokeWidth={1.8} aria-hidden />}
            </button>
          ) : null}
          <p className="fuwi-hint" aria-live="polite">{listening && draft ? `“${draft}”` : dictation.supported ? hint : "Derdini yaz, gerisini Fuwi halletsin."}</p>
        </div>
        <div className="fuwi-dock">
          {composer}
          <div className="fuwi-chips">
            {quick.map(item => <button type="button" key={item.label} onClick={() => send(item.message)}>{item.label}</button>)}
            <button type="button" className="is-usta" onClick={() => send("Usta olmak istiyorum")}>Usta ol</button>
          </div>
          {districtName ? <p className="fuwi-place"><MapPin size={14} aria-hidden /> {districtName}</p> : null}
        </div>
      </section>
    );
  }

  return (
    <section className="fuwi-entry is-chat" aria-label="Fuwi sohbeti">
      <div className="fuwi-chat-head">
        <button type="button" className="fuwi-back" onClick={reset} aria-label="Baştan başla"><ArrowLeft size={20} aria-hidden /></button>
        <strong>Fuwi</strong>
        {districtName ? <span className="fuwi-place"><MapPin size={14} aria-hidden /> {districtName}</span> : <span />}
      </div>
      <div className="fuwi-log" ref={log} role="log" aria-live="polite" aria-busy={busy}>
        {turns.map(turn => (
          <TurnView key={turn.id} turn={turn} districts={districts} categories={categories} busy={busy}
            onDistrict={chooseDistrict} onCategory={chooseCategory} onConsent={() => void submitApplication()}
            onDocsSent={async () => { drop("usta-docs"); say("Belgelerini düzenleyip başvuruna ekledim; ekibimiz inceleyecek."); const state = await getUstaState(); if (state.signedIn) faceStep(state); }} />
        ))}
        {busy && <p className="fuwi-typing"><Loader2 className="fuwi-spin" size={16} aria-hidden /> Fuwi düşünüyor…</p>}
        {listening && <p className="fuwi-typing"><Mic size={16} aria-hidden /> {draft ? `“${draft}”` : "Dinliyorum…"}</p>}
      </div>
      {composer}
    </section>
  );
}

function FaceCard({ approved, devices }: { approved: boolean; devices: number }) {
  const [state, setState] = useState<"idle" | "working" | "done" | "error">(devices > 0 ? "done" : "idle");
  const [note, setNote] = useState("");
  async function add() {
    setState("working"); setNote("");
    try {
      if (!(await faceSupported())) { setState("error"); setNote("Bu cihazda Face ID ya da parmak izi kurulu değil. Telefonundan açıp tekrar dene."); return; }
      await addThisDevice("Telefonum");
      setState("done");
    } catch {
      setState("error"); setNote("Face ID eklenemedi. Tekrar dene.");
    }
  }
  return (
    <div className="fuwi-card">
      <div className="fuwi-card-top"><span className="fuwi-avatar"><ScanFace size={26} aria-hidden /></span><div><strong>Face ID</strong><span>İşe her başlarken yüzünle onaylarsın</span></div></div>
      {state === "done" ? <p className="fuwi-ok"><Check size={18} aria-hidden /> Face ID hazır. Yüz verin telefonundan çıkmaz.</p>
        : approved ? <>
          <p className="fuwi-card-note">Müşterinin kapısında işe başlarken yüzünle ya da parmak izinle onaylarsın. Yüz verin telefonundan hiç çıkmaz.</p>
          {note ? <p className="fuwi-doc-note" role="alert">{note}</p> : null}
          <button type="button" className="fuwi-primary" onClick={() => void add()} disabled={state === "working"}>{state === "working" ? "Bekleniyor…" : "Face ID ekle"}</button>
        </>
        : <p className="fuwi-card-note">Başvurun onaylanınca Face ID&apos;ni burada tek dokunuşla ekleyeceksin; seni SMS ile haberdar ederiz. İşe her başlarken müşterinin yanında yüzünle onaylarsın.</p>}
    </div>
  );
}

function TurnView({ turn, districts, categories, busy, onDistrict, onCategory, onConsent, onDocsSent }: {
  turn: Turn; districts: Option[]; categories: Option[]; busy: boolean;
  onDistrict: (option: Option, purpose: "match" | "usta") => void; onCategory: (option: Option) => void; onConsent: () => void; onDocsSent: () => void;
}) {
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState("");
  switch (turn.kind) {
    case "user":
      return <p className="fuwi-bubble is-user">{turn.text}</p>;
    case "text":
      return <div className="fuwi-line"><p>{turn.text}</p>{turn.link && <Link className="fuwi-link" href={turn.link.href}>{turn.link.label} <ArrowRight size={16} aria-hidden /></Link>}</div>;
    case "emergency":
      return <div className="fuwi-emergency" role="alert"><p>{turn.text}</p><a href="tel:112"><Phone size={18} aria-hidden /> 112&apos;yi ara</a></div>;
    case "usta-login":
      return <Link className="fuwi-primary" href={turn.href}>Telefonla giriş yap</Link>;
    case "usta-consent":
      return (
        <div className="fuwi-consent">
          <LegalNoticeDisclosure notice={PROVIDER_APPLICATION_NOTICE} summary="Başvurun için hangi verilerin, neden ve ne kadar süreyle işlendiğini anlatır." />
          <button type="button" className="fuwi-primary" onClick={onConsent} disabled={busy}>Okudum, başvurumu gönder</button>
        </div>
      );
    case "usta-docs":
      return <UstaDocsCard documents={turn.state.documents} onSent={() => onDocsSent()} />;
    case "usta-face":
      return <FaceCard approved={turn.approved} devices={turn.devices} />;
    case "ask-category":
      // Meslek listesi okunamazsa başvuru formu doğrudan açılır (form kendi listesini yeniden yükler).
      if (!categories.length) return <Link className="fuwi-primary" href="/provider-application">Başvuru formunu aç</Link>;
      return <div className="fuwi-options">{categories.map(option => <button type="button" key={option.id} onClick={() => onCategory(option)}>{option.name}</button>)}</div>;
    case "ask-district": {
      const needle = fold(filter.trim());
      const list = needle ? districts.filter(option => fold(option.name).includes(needle)) : districts.slice(0, 8);
      return (
        <div className="fuwi-options">
          {list.slice(0, 12).map(option => <button type="button" key={option.id} onClick={() => onDistrict(option, turn.purpose)}>{option.name}</button>)}
          <label className="fuwi-filter"><span className="sr-only">İlçe ara</span><input value={filter} onChange={event => setFilter(event.target.value)} placeholder="Başka ilçe ara" /></label>
        </div>
      );
    }
    case "services":
      return (
        <div className="fuwi-line">
          <p>{turn.title}</p>
          <div className="fuwi-rows">{turn.services.map(service => <Link key={service.id} href={service.href}><span>{service.name}</span>{service.startingPriceMinor ? <small>{money(service.startingPriceMinor)}&apos;den</small> : null}<ArrowRight size={16} aria-hidden /></Link>)}</div>
        </div>
      );
    case "result": {
      const best = turn.best;
      const change = best.bookingHref.replace(/([?&])slot=[^&]*&?/, "$1").replace(/[?&]$/, "");
      return (
        <div className="fuwi-result">
          <h2>{turn.title}</h2>
          <article className="fuwi-card" aria-label={`Önerilen usta: ${best.providerName}`}>
            <div className="fuwi-card-top">
              {best.profileImageUrl ? <span className="fuwi-avatar" style={{ backgroundImage: `url(${JSON.stringify(best.profileImageUrl)})` }} aria-hidden /> : <span className="fuwi-avatar" aria-hidden>{initials(best.providerName)}</span>}
              <div><Link className="fuwi-provider-link" href={`/providers/${best.providerId}`}>{best.providerName}</Link><span>{[best.variantName || best.serviceName, best.rating ? `★ ${best.rating.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}` : null].filter(Boolean).join(" · ")}</span></div>
            </div>
            {best.reasons.length ? <p className="fuwi-reasons">{best.reasons.join(" · ")}</p> : null}
            <dl className="fuwi-facts">
              <div><dt className="sr-only">Saat</dt><dd><Clock3 size={18} aria-hidden /> {best.when}</dd><Link href={change}>Değiştir</Link></div>
              <div><dt className="sr-only">Fiyat</dt><dd>{money(best.priceMinor)}</dd><span>Ödeme iş bitince ustaya geçer</span></div>
            </dl>
            <Link className="fuwi-primary" href={best.bookingHref}>Onayla</Link>
          </article>
          {turn.others.length > 0 && (
            <div className="fuwi-more">
              <button type="button" aria-expanded={more} onClick={() => setMore(value => !value)}>{turn.others.length} seçenek daha <ChevronDown size={18} aria-hidden /></button>
              {more && <div className="fuwi-rows">{turn.others.map(match => <Link key={match.offerId} href={match.bookingHref}><span>{match.providerName}<small>{match.when}{match.rating ? ` · ★ ${match.rating.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}` : ""}</small></span><small>{money(match.priceMinor)}</small><ArrowRight size={16} aria-hidden /></Link>)}</div>}
            </div>
          )}
        </div>
      );
    }
  }
}
