"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Clock3, Loader2, MapPin, Mic, Phone, Square, Wrench } from "lucide-react";
import { slotLabel, type AssistantMatch } from "@/lib/ai/assistant-match";
import { detectAssistantIntent } from "@/lib/ai/intents";
import { useDistrictPreference } from "@/lib/app/district-preference";
import { money } from "@/lib/commerce/display";
import { appRoutes } from "@/lib/constants/navigation";
import { persistSessionFormDraft } from "@/lib/hooks/useSessionFormDraft";
import { useSpeechDictation } from "@/lib/hooks/useSpeechDictation";

// Fuwi tek giriş: müşteri derdini yazar ya da söyler; Fuwi hizmeti bulur, ilçesine hizmet veren ustalardan
// en yakın saati, puanı ve fiyatı en iyi olanı tek kartta sunar. Usta adayı aynı kutudan başvurusunu başlatır.

type Option = { id: string; name: string };
type AnalyzeBody = {
  analysis?: { summary?: string; likelyIssue?: string; urgency?: string; emergencyMessage?: string | null; followUpQuestions?: string[] };
  action?: { type?: string; href?: string; label?: string } | null;
  matches?: AssistantMatch[];
  services?: { id: string; name: string; href: string; startingPriceMinor: number | null }[];
  message?: string;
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
  | { id: number; kind: "usta-ready"; category: Option; district: Option };
type NewTurn = Turn extends infer T ? (T extends Turn ? Omit<T, "id"> : never) : never;

const quick = [
  { label: "Tesisat", message: "Tesisatta sorun var, usta lazım" },
  { label: "Temizlik", message: "Ev temizliği istiyorum" },
] as const;

const fold = (value: string) => value.toLocaleLowerCase("tr");
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toLocaleUpperCase("tr")).join("");
}

export function FuwiEntry({ districts, categories }: { districts: Option[]; categories: Option[] }) {
  const router = useRouter();
  const [districtName, setDistrictName] = useDistrictPreference(districts.map(district => district.name));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [usta, setUsta] = useState<{ category?: Option }>({});
  const nextId = useRef(1);
  const log = useRef<HTMLDivElement>(null);
  const chatting = turns.length > 0;

  const push = useCallback((...items: NewTurn[]) => {
    setTurns(current => [...current, ...items.map(item => ({ ...item, id: nextId.current++ }) as Turn)]);
  }, []);

  useEffect(() => {
    log.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns.length]);

  const history = useCallback(() => turns.flatMap(turn =>
    turn.kind === "user" ? [{ role: "user", content: turn.text }] : turn.kind === "text" || turn.kind === "result" || turn.kind === "services" ? [{ role: "assistant", content: turn.kind === "text" ? turn.text : turn.title }] : [],
  ).slice(-6), [turns]);

  const ask = useCallback(async (message: string, district: string) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("message", message);
      form.append("district", district);
      form.append("history", JSON.stringify(history()));
      const response = await fetch("/api/ai-assistant/analyze", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as AnalyzeBody;
      if (!response.ok) {
        push({ kind: "text", text: response.status === 429 ? "Çok hızlı oldu. Birkaç saniye sonra tekrar dene." : "Şu an yanıt veremedim. Bir kez daha dener misin?" });
        return;
      }
      const analysis = body.analysis ?? {};
      if (analysis.urgency === "emergency") {
        push({ kind: "emergency", text: analysis.emergencyMessage || "Bu acil bir durum olabilir. Önce güvenliğini sağla ve 112'yi ara." });
        return;
      }
      if (body.action?.type === "provider_application") { startUsta(); return; }
      if (body.action?.href) { push({ kind: "text", text: analysis.summary || "Buradan devam edebilirsin.", link: { href: body.action.href, label: body.action.label || "Aç" } }); return; }
      const now = Date.now();
      const matches = (body.matches ?? []).filter(match => match.slot).map(match => ({ ...match, when: slotLabel(match.slot!.starts_at, now) }));
      const issue = (analysis.likelyIssue || "").replace(/[.\s]+$/, "");
      if (matches.length) {
        push({ kind: "result", title: issue ? `${issue}. En iyisi hazır.` : "En iyisi hazır.", best: matches[0], others: matches.slice(1) });
      } else if (body.services?.length) {
        push({ kind: "services", title: `${issue || "Uygun hizmetler"}. ${district} için şu an boş saat bulamadım; hizmeti açıp başka gün seçebilirsin.`, services: body.services.slice(0, 3) });
      } else {
        push({ kind: "text", text: analysis.followUpQuestions?.[0] || analysis.summary || "Biraz daha anlatır mısın? Ne oldu, nerede?" });
      }
    } catch {
      push({ kind: "text", text: "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene." });
    } finally {
      setBusy(false);
    }
    // startUsta yalnızca setState çağırır; bağımlılık döngüsü yaratmamak için listede yok.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, push]);

  function startUsta() {
    setUsta({});
    push({ kind: "text", text: "Harika, başvurunu birlikte hazırlayalım. Hangi işi yapıyorsun?" }, { kind: "ask-category" });
  }

  const send = useCallback((raw: string) => {
    const text = raw.replace(/\s+/g, " ").trim().slice(0, 600);
    if (!text || busy) return;
    setDraft("");
    push({ kind: "user", text });
    if (detectAssistantIntent(text)?.action.type === "provider_application") { startUsta(); return; }
    if (!districtName) {
      setPending(text);
      push({ kind: "text", text: "Hangi ilçedesin? Sana en yakın ustayı bulayım." }, { kind: "ask-district", purpose: "match" });
      return;
    }
    void ask(text, districtName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, busy, districtName, push]);

  const dictation = useSpeechDictation(useCallback((text: string) => send(text), [send]), setDraft);

  function chooseDistrict(option: Option, purpose: "match" | "usta") {
    setTurns(current => current.filter(turn => turn.kind !== "ask-district"));
    push({ kind: "user", text: option.name });
    if (purpose === "usta") {
      if (usta.category) push({ kind: "usta-ready", category: usta.category, district: option });
      return;
    }
    setDistrictName(option.name);
    if (pending) { const message = pending; setPending(null); void ask(message, option.name); }
  }

  function chooseCategory(option: Option) {
    setTurns(current => current.filter(turn => turn.kind !== "ask-category"));
    setUsta({ category: option });
    push({ kind: "user", text: option.name }, { kind: "text", text: "Hangi ilçede çalışıyorsun?" }, { kind: "ask-district", purpose: "usta" });
  }

  function finishUsta(category: Option, district: Option) {
    try { persistSessionFormDraft("fuwu:pending-provider-application", { fullName: "", phone: "", categoryId: category.id, districtId: district.id }); } catch { /* Form yine açılır. */ }
    router.push(appRoutes.providerApplication);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  function reset() {
    setTurns([]); setPending(null); setUsta({}); setDraft("");
  }

  const listening = dictation.listening;
  const micLabel = listening ? "Dinlemeyi durdur" : "Konuşarak anlat";
  const hint = listening ? "Dinliyorum…" : dictation.transcribing ? "Yazıya çevriliyor…" : dictation.error || "Dokun ve söyle";

  const composer = (
    <form className="fuwi-composer" onSubmit={submit} role="search" aria-label="Fuwi'ye sor">
      <label className="sr-only" htmlFor="fuwi-input">Ne lazım?</label>
      <input id="fuwi-input" value={draft} onChange={event => setDraft(event.target.value)} placeholder={chatting ? "Bir şey ekle…" : "ya da yaz…"} autoComplete="off" enterKeyHint="send" maxLength={600} disabled={busy} />
      {chatting && dictation.supported && (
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
          <p className="fuwi-hint" aria-live="polite">{dictation.supported ? hint : "Derdini yaz, gerisini Fuwi halletsin."}</p>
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
        {turns.map(turn => <TurnView key={turn.id} turn={turn} districts={districts} categories={categories} onDistrict={chooseDistrict} onCategory={chooseCategory} onUsta={finishUsta} />)}
        {busy && <p className="fuwi-typing"><Loader2 className="fuwi-spin" size={16} aria-hidden /> Fuwi en iyisini arıyor…</p>}
      </div>
      {composer}
    </section>
  );
}

function TurnView({ turn, districts, categories, onDistrict, onCategory, onUsta }: {
  turn: Turn; districts: Option[]; categories: Option[];
  onDistrict: (option: Option, purpose: "match" | "usta") => void; onCategory: (option: Option) => void; onUsta: (category: Option, district: Option) => void;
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
    case "ask-category":
      // Meslek listesi okunamazsa başvuru formu doğrudan açılır (form kendi listesini yeniden yükler).
      if (!categories.length) return <Link className="fuwi-primary" href={appRoutes.providerApplication}>Başvuru formunu aç</Link>;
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
    case "usta-ready":
      return (
        <div className="fuwi-card">
          <div className="fuwi-card-top"><span className="fuwi-avatar"><Wrench size={24} aria-hidden /></span><div><strong>{turn.category.name}</strong><span>{turn.district.name}</span></div></div>
          <p className="fuwi-card-note">Kalan: ad, telefon ve SMS kodu. Belgelerini onaydan sonra tek seferde atarsın.</p>
          <button type="button" className="fuwi-primary" onClick={() => onUsta(turn.category, turn.district)}>Başvuruyu tamamla</button>
        </div>
      );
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
