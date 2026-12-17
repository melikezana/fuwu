"use client";
import { useEffect, useRef, useState } from "react";
import { Languages, MessageCircle, PhoneCall, Send } from "lucide-react";
import { detectLang, translateLabel } from "@/lib/fuwi/detect-lang";
import { useFuwiLocale } from "@/lib/fuwi/locale-preference";
import type { OrderStatus } from "@/lib/commerce/types";

// Martı TAG kalıbı: müşteri ile usta sipariş içinden yazışır ve birbirini FUWU santral numarasıyla arar.
// Gerçek telefon numaraları hiçbir zaman gösterilmez; mesajdaki numara, e-posta ve IBAN maskelenir.
type Message = { id: string; side: "customer" | "provider"; body: string; created_at: string; read: boolean };
const CALLABLE: OrderStatus[] = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];
// Hazır yanıtlar: sahada telefonla uzun yazı yazmak zorunda kalınmasın (dokununca kutuya gelir, gönder yine kişide).
const QUICK = {
  provider: ["Yola çıktım, birazdan oradayım.", "Kapıdayım.", "10 dakika gecikeceğim, kusura bakmayın.", "İş bitti, kontrol edebilir misiniz?"],
  customer: ["Kapıyı açıyorum.", "Apartman girişindeyim.", "Biraz gecikebilirim.", "Zile basmanız yeterli."],
};
const time = (value: string) => new Date(value).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export function OrderContact({ orderId, status, isProvider, otherName }: { orderId: string; status: OrderStatus; isProvider: boolean; otherName: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const mine = isProvider ? "provider" : "customer";
  // Usta tarafı Türkçe okur; müşteri Fuwi'de seçtiği dili (varsayılan Türkçe).
  const [customerLang] = useFuwiLocale();
  const viewerLang = isProvider ? "tr" : customerLang;
  const [translated, setTranslated] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState<string | null>(null);
  // "Ara" yalnızca santral bağlıyken görünür; kapalıyken hep hata veren düğme gösterilmez.
  const [canCall, setCanCall] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetch(`/api/commerce/orders/${orderId}/call`).then(response => response.json()).then(data => { if (alive) setCanCall(data?.available === true); }, () => undefined);
    return () => { alive = false; };
  }, [orderId]);

  async function translate(id: string) {
    if (translating) return;
    setTranslating(id); setNote(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}/messages/translate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [id], target: viewerLang }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.translations?.[id]) { setNote({ tone: "error", text: data.message || "Çeviri şu anda yapılamıyor." }); return; }
      setTranslated(current => ({ ...current, [id]: data.translations[id] }));
    } catch { setNote({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." }); } finally { setTranslating(null); }
  }

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const response = await fetch(`/api/commerce/orders/${orderId}/messages`, { cache: "no-store" });
        const data = await response.json();
        if (!alive || !response.ok) return;
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        setOpen(Boolean(data.open));
      } catch { /* bir sonraki turda yeniden denenir */ }
    };
    void load();
    const timer = setInterval(load, 6000);
    // Sayfa öne gelince ve bağlantı dönünce beklemeden yenilenir (arka plandan dönen telefon eski mesajları göstermez).
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", load);
    return () => { alive = false; clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("online", load); };
  }, [orderId]);

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages.length]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true); setNote(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
      const data = await response.json();
      if (!response.ok) { setNote({ tone: "error", text: data.message || "Mesaj gönderilemedi." }); return; }
      setMessages(current => [...current, data.message]); setText("");
      if (data.message?.redacted) setNote({ tone: "ok", text: "Güvenliğin için numara, e-posta ve IBAN gizlendi. İletişimi uygulama içinde sürdürün." });
    } catch { setNote({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." }); } finally { setBusy(false); }
  }

  async function call() {
    if (busy) return;
    setBusy(true); setNote(null);
    try {
      const response = await fetch(`/api/commerce/orders/${orderId}/call`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await response.json();
      setNote({ tone: response.ok ? "ok" : "error", text: data.message || (response.ok ? "Arama başlatıldı." : "Arama başlatılamadı.") });
    } catch { setNote({ tone: "error", text: "Bağlantı kurulamadı. Tekrar dene." }); } finally { setBusy(false); }
  }

  return (
    <section id="order-chat" className="commerce-panel order-contact" aria-labelledby="order-contact-title">
      <div className="order-contact-head">
        <h2 id="order-contact-title"><MessageCircle size={20} aria-hidden /> {otherName} ile iletişim</h2>
        {canCall && CALLABLE.includes(status) && <button type="button" className="commerce-secondary" disabled={busy} onClick={call}><PhoneCall size={17} aria-hidden /> Ara</button>}
      </div>
      <p className="commerce-help">{canCall ? "Aramalar FUWU numarasıyla yapılır; iki taraf da birbirinin numarasını görmez." : "Numaralar gizli; buradan yazışırsınız."}</p>
      <ol ref={list} className="order-chat" aria-live="polite">
        {messages.length === 0 ? <li className="order-chat-empty">Henüz mesaj yok. Adres tarifi, kapı zili ya da gecikme için buradan yaz.</li> : messages.map(m => (
          <li key={m.id} className={m.side === mine ? "is-mine" : "is-theirs"}>
            <span dir="auto">{m.body}</span>
            {translated[m.id] && <span className="order-chat-translation" dir="auto" lang={viewerLang}>{translated[m.id]}</span>}
            {m.side !== mine && !translated[m.id] && (() => { const lang = detectLang(m.body); return lang && lang !== viewerLang ? <button type="button" className="order-chat-translate" disabled={translating === m.id} onClick={() => translate(m.id)}><Languages size={14} aria-hidden /> {translateLabel[viewerLang]}</button> : null; })()}
            <small>{time(m.created_at)}{m.side === mine && m.read ? " · Okundu" : ""}</small>
          </li>
        ))}
      </ol>
      {open ? (
        <>
        <div className="order-chat-quick" aria-label="Hazır yanıtlar">{QUICK[mine].map(reply => <button key={reply} type="button" onClick={() => setText(reply)}>{reply}</button>)}</div>
        <form className="order-chat-form" onSubmit={send}>
          <label className="sr-only" htmlFor={`chat-${orderId}`}>Mesaj</label>
          <input id={`chat-${orderId}`} value={text} onChange={e => setText(e.target.value.slice(0, 1000))} placeholder="Mesaj yaz…" autoComplete="off" />
          <button type="submit" className="commerce-button" disabled={busy || !text.trim()} aria-label="Gönder"><Send size={17} aria-hidden /></button>
        </form>
        </>
      ) : <p className="commerce-help">Bu sipariş için mesajlaşma kapandı.</p>}
      {note && <p role={note.tone === "error" ? "alert" : "status"} className={note.tone === "error" ? "commerce-error" : "commerce-notice"}>{note.text}</p>}
    </section>
  );
}
