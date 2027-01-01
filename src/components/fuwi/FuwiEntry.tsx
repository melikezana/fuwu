"use client";

import { trackProductFunnel } from "@/services/analytics";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Camera, Check, ChevronDown, Clock3, Loader2, LocateFixed, MapPin, Mic, Phone, ScanFace, Square, Volume2, VolumeX, X, Trash2 } from "lucide-react";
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
import { BOOKING_NOTE_LIMIT, saveConversationalOrder, stripContact } from "@/lib/commerce/booking-draft";
import { FUWI_LANGS, FUWI_TEXT, distanceIn, docLabelIn, isRtl, numberIn, reasonIn, slotLabelIn, speechLang, voiceCommand, type FuwiText } from "@/lib/fuwi/i18n";
import { useFuwiLocale } from "@/lib/fuwi/locale-preference";
import { foldPlace, nearestDistrictSlug, type GeoPoint } from "@/lib/geo/istanbul";
import { locateCustomer, locationPermissionGranted, useCustomerLocation, type LocateError, type SavedLocation } from "@/lib/geo/useCustomerLocation";
import { isPlatformQuestion } from "@/lib/ai/fuwu-knowledge";
import { resizeImage } from "@/components/ai/ImageUploader";
import { useSpeaker } from "@/lib/hooks/useSpeaker";
import { useSpeechDictation } from "@/lib/hooks/useSpeechDictation";
import { FuwiDot, RevealText } from "@/components/fuwi/FuwiDot";
import { FuwiFeedback, type FeedbackMeta } from "@/components/fuwi/FuwiFeedback";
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
// - Konum (Getir / Uber kalıbı): "Konumumu kullan" GPS'ten ilçe ve mahalleyi bulur; ustalar yakınlığa göre de sıralanır
//   ve kartta "1,2 km · ~8 dk" görünür. İzin daha önce verildiyse konum sessizce yenilenir.
// - Sesli ajan: mikrofonla başlayan sohbette Fuwi cevabını sesli okur, soru sorduysa yeniden dinler; sonuç kartında
//   "onayla", "değiştir", "diğer" gibi kısa sesli komutları anlar. Sesli yanıt tek dokunuşla kapatılır.

type Option = { id: string; name: string };
type Signed = Extract<UstaState, { signedIn: true }>;
type AnalyzeBody = {
  analysis?: { summary?: string; likelyIssue?: string; urgency?: string; category?: string; riskLevel?: string | null; knowledgeRefs?: string[]; emergencyMessage?: string | null; followUpQuestions?: string[]; safeFirstSteps?: string[] };
  degraded?: boolean;
  imageIgnored?: boolean;
  specialDataRedacted?: boolean;
  conversationId?: string | null;
  action?: { type?: string; href?: string; label?: string } | null;
  matches?: AssistantMatch[];
  services?: { id: string; name: string; href: string; startingPriceMinor: number | null; offerCount?: number }[];
};
type Match = AssistantMatch & { when: string };
type SortKey = "soon" | "price" | "distance" | "rating";
/** Sonuç kartındaki sıralama çipleri: sunucu sırası "soon" varsayılır; diğerleri istemcide yeniden sıralar (veri aynı, uydurma yok). */
function sortMatches(list: Match[], key: SortKey): Match[] {
  const by: Record<SortKey, (a: Match, b: Match) => number> = {
    soon: (a, b) => Date.parse(a.slot?.starts_at ?? "") - Date.parse(b.slot?.starts_at ?? ""),
    price: (a, b) => a.priceMinor - b.priceMinor,
    distance: (a, b) => (a.distance?.meters ?? Number.MAX_SAFE_INTEGER) - (b.distance?.meters ?? Number.MAX_SAFE_INTEGER),
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviewCount - a.reviewCount,
  };
  return [...list].sort(by[key]);
}
type Turn =
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "text"; text: string; link?: { href: string; label: string } }
  | { id: number; kind: "emergency"; text: string }
  | { id: number; kind: "result"; title: string; best: Match; others: Match[]; sort?: SortKey }
  | { id: number; kind: "services"; title: string; services: NonNullable<AnalyzeBody["services"]> }
  | { id: number; kind: "feedback"; meta: FeedbackMeta }
  | { id: number; kind: "ask-district"; purpose: "usta" }
  | { id: number; kind: "ask-location" }
  | { id: number; kind: "ask-category" }
  | { id: number; kind: "ask-job" }
  | { id: number; kind: "usta-login"; href: string }
  | { id: number; kind: "usta-consent" }
  | { id: number; kind: "usta-docs"; state: Signed }
  | { id: number; kind: "usta-face"; approved: boolean; devices: number }
  | { id: number; kind: "order" };
type NewTurn = Turn extends infer T ? (T extends Turn ? Omit<T, "id"> : never) : never;
type Expect = "name" | "phone" | "code" | null;
type Usta = { category?: Option; district?: Option; name?: string; phone?: string; smsSkipped?: boolean; smsEnabled?: boolean };
/** Konuşarak sipariş: Fuwi adres, not ve ödeme tercihini sohbette toplar; sözleşme onayı sipariş sayfasının son adımında kalır. */
type OrderForm = { match: Match; address: string; note: string; payment: "PAY_AT_DOOR" | "CARD" };
type PayOptions = { card: boolean; payAtDoor: boolean };
/** Yazılan/söylenen metin adrese benziyor mu? (mahalle, sokak, no, daire… ya da sayı içeren uzun metin) */
const looksLikeAddress = (text: string) => /(mah|mahalle|sok|sokak|cad|cadde|bulvar|blv|no\b|no:|daire|kat\b|apt|apartman|site|street|st\.|flat|floor|شارع|حي|улица|ул\.|дом|кв)/i.test(text) || (/\d/.test(text) && text.split(/\s+/).length >= 3);

const fold = (value: string) => value.toLocaleLowerCase("tr");
const pointOf = (location: SavedLocation | null): GeoPoint | null => (location?.source === "gps" && location.lat != null && location.lng != null ? { lat: location.lat, lng: location.lng } : null);
/** Metinde geçen seçenek adı ("Kadıköy'deyim" → Kadıköy). */
const named = (text: string, options: Option[]) => { const value = foldPlace(text); return options.find(option => foldPlace(option.name).length > 2 && value.includes(foldPlace(option.name))) ?? null; };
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
  const router = useRouter();
  const [districtName, setDistrictName] = useDistrictPreference(districts.map(district => district.name));
  const [locale, setLocale] = useFuwiLocale();
  const t = FUWI_TEXT[locale];
  const dir = isRtl(locale) ? "rtl" : "ltr";
  const { location, locating, error: locError, locate, setManualDistrict } = useCustomerLocation();
  const speaker = useSpeaker(speechLang(locale));
  const [placeOpen, setPlaceOpen] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  /** Mikrofonla başlayan sohbet: Fuwi sesli cevaplar ve gerektiğinde yeniden dinler. Yazmaya geçilince kapanır. */
  const handsFree = useRef(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [order, setOrder] = useState<OrderForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  // Sorunun fotoğrafı: bir sonraki soruyla birlikte gönderilir, sonra temizlenir.
  const [photo, setPhoto] = useState<File | null>(null);
  const photoRef = useRef<File | null>(null);
  useEffect(() => { photoRef.current = photo; }, [photo]);
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);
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
      usta.current = { smsEnabled: state.smsEnabled };
      say(t.usta.start);
      push({ kind: "ask-category" });
    } catch {
      say(t.usta.stateFailed);
    } finally {
      setBusy(false);
    }
  }, [docsStep, push, say, t]);

  // "Usta Ol" bağlantıları ve girişten dönen usta aynı yere gelir (/?fuwi=usta): sohbet kaldığı yerden sürer.
  // Ana sayfadayken menüden basılsa da (sayfa yeniden yüklenmeden) çalışır.
  const ustaLink = useSearchParams().get("fuwi") === "usta";
  useEffect(() => {
    if (!ustaLink) { resumed.current = false; return; }
    if (resumed.current) return;
    resumed.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    document.querySelector(".fuwi-entry")?.scrollIntoView({ block: "start", behavior: "smooth" });
    window.setTimeout(() => { push({ kind: "user", text: t.ustaMessage }); void startUsta(); }, 0);
  }, [ustaLink, push, startUsta, t]);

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
        // SMS kodu gönderilemiyorsa (Netgsm kapalı) kod beklenmez: başvuru alınır, ekip arayarak doğrular.
        if (usta.current.smsEnabled === false || !db) {
          usta.current.smsSkipped = true; setExpect(null);
          say(t.usta.smsDown);
          push({ kind: "usta-consent" });
          return;
        }
        const { data: updated, error } = await db.auth.updateUser({ phone });
        // Supabase telefon doğrulamasını kapalı tutuyorsa numara kodsuz yazılır (new_phone beklemez): kod istenmez.
        if (!error && updated.user && !updated.user.new_phone && sanitizePhone(updated.user.phone || "") === phone) {
          setExpect(null); say(t.usta.phoneDone); push({ kind: "usta-consent" }); return;
        }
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
  const districtOf = useCallback((slug: string | null | undefined) => (slug ? districts.find(option => foldPlace(option.name) === slug) ?? null : null), [districts]);

  const ask = useCallback(async (message: string, district: string, point?: GeoPoint | null) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("message", message);
      form.append("district", district);
      // Konum yalnızca seçili ilçeyle uyumluysa gönderilir (ustalara uzaklık için; sunucuda saklanmaz).
      const shared = point ?? (districtOf(location?.district)?.name === district ? pointOf(location) : null);
      if (shared) { form.append("latitude", String(shared.lat)); form.append("longitude", String(shared.lng)); }
      form.append("history", JSON.stringify(history()));
      form.append("locale", locale);
      const image = photoRef.current;
      if (image) { form.append("image", image, image.name); photoRef.current = null; setPhoto(null); }
      const response = await fetch("/api/ai-assistant/analyze", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as AnalyzeBody;
      if (!response.ok) { say(response.status === 429 ? t.rate : t.failed); return; }
      // Yapay zekâya ulaşılamayınca kural tabanlı yanıt Türkçe gelir; başka dilde yalnızca eşleşme ve kalıp metinler kullanılır.
      const analysis = body.degraded && locale !== "tr" ? { urgency: body.analysis?.urgency } as NonNullable<AnalyzeBody["analysis"]> : body.analysis ?? {};
      // Şeffaflık: kural tabanlı yedek yanıt ve değerlendirilemeyen fotoğraf kullanıcıya açıkça söylenir (AI denetimi, 23 Aralık).
      if (body.degraded) push({ kind: "text", text: body.imageIgnored ? `${t.degradedNote} ${t.imageIgnored}` : t.degradedNote });
      // KVKK: özel nitelikli veri modele gitmeden maskelendi; kullanıcıya kibarca söylenir.
      if (body.specialDataRedacted) push({ kind: "text", text: t.specialDataNote });
      if (analysis.urgency === "emergency") { push({ kind: "emergency", text: analysis.emergencyMessage || t.emergency }); return; }
      if (body.action?.type === "provider_application") { void startUsta(); return; }
      if (body.action?.type === "orders" && body.action.href) { push({ kind: "text", text: locale === "tr" && analysis.summary ? analysis.summary : t.orders, link: { href: body.action.href, label: body.action.label || t.ordersLink } }); return; }
      if (body.action?.href) { push({ kind: "text", text: analysis.summary || t.followUp, link: { href: body.action.href, label: body.action.label || t.ordersLink } }); return; }
      // Kısa konuş: usta gösterilecekse ayrı açıklama balonu yok, sorun kart başlığında yazar. Yalnızca müşterinin
      // kendi yapabileceği küçük işte (sunucu adım gönderdiyse) tek cümle ve en fazla üç kısa adım gösterilir.
      const steps = (analysis.safeFirstSteps ?? []).slice(0, 3);
      const guidance = analysis.summary && steps.length && (body.matches?.length || body.services?.length) ? [analysis.summary, ...steps.map(step => `• ${step}`)].join("\n") : "";
      if (guidance) push({ kind: "text", text: guidance });
      const now = Date.now();
      const matches = (body.matches ?? []).filter(match => match.slot).map(match => ({ ...match, reasons: match.reasons.map(reason => reasonIn(locale, reason)), when: slotLabelIn(locale, match.slot!.starts_at, now) }));
      const rawIssue = (analysis.likelyIssue || "").replace(/[.\s]+$/, "");
      // Yapay zekâ geçici olarak yokken kalıp etiket yerine doğal bir giriş cümlesi kurulur.
      const issue = rawIssue && body.degraded ? t.understood(rawIssue) : rawIssue;
      // Geri bildirim yalnızca arıza analizi dönen turlarda istenir (platform cevabı ve yönlendirmelerde değil).
      const feedback: FeedbackMeta | null = analysis.category ? { category: analysis.category, riskLevel: analysis.riskLevel ?? null, knowledgeRefs: analysis.knowledgeRefs ?? [], degraded: Boolean(body.degraded), conversationId: body.conversationId ?? null, locale } : null;
      if (matches.length) { setExpanded(null); push({ kind: "result", title: issue ? `${issue}. ${t.bestReady}` : t.bestReady, best: matches[0], others: matches.slice(1) }); }
      else if (body.services?.length) {
        // Hizmet sayfası ilçeyi yeniden sormasın: bağlantılar seçili ilçeyle açılır.
        const services = body.services.slice(0, 3).map(service => ({ ...service, href: withDistrict(service.href, district) }));
        const anyPro = body.services.some(service => (service.offerCount ?? 1) > 0);
        push({ kind: "services", title: `${issue || t.services}. ${anyPro ? t.noSlot(district) : t.noProvider(district)}`, services });
        // Usta yoksa çıkmaz sokak değil: talep destek ekibine hizmet ve ilçe dolu olarak gider, ekip usta bulup döner.
        if (!anyPro && services[0]) push({ kind: "text", text: t.askUsText, link: { href: `/iletisim?konu=${encodeURIComponent(t.askUsTopic(services[0].name, district))}`, label: t.askUs } });
      }
      else say(analysis.followUpQuestions?.[0] || analysis.summary || t.followUp);
      if (feedback && locale === "tr") push({ kind: "feedback", meta: feedback });
    } catch {
      say(t.offline);
    } finally {
      setBusy(false);
    }
  }, [districtOf, history, location, locale, push, say, startUsta, t]);

  // ---- Konuşarak sipariş ----
  // Yalnızca açık ödeme yöntemleri gösterilir: şirket kurulana kadar kapıda ödeme, kart açılınca ikisi birden.
  const [payOptions, setPayOptions] = useState<PayOptions>({ card: false, payAtDoor: true });
  useEffect(() => {
    let alive = true;
    fetch("/api/commerce/payment-options").then(r => (r.ok ? r.json() : null)).then(data => {
      if (alive && data && typeof data.card === "boolean" && typeof data.payAtDoor === "boolean") setPayOptions({ card: data.card, payAtDoor: data.payAtDoor });
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  /** "Onayla": ödeme sayfasına atlamak yerine adres, not ve ödeme sohbette toplanır. */
  const startOrder = useCallback((match: Match) => {
    // Not: müşterinin kendi anlatımı (kısa komutlar ve konum satırları hariç); iletişim bilgisi ayıklanır.
    const said = turns.flatMap(turn => (turn.kind === "user" && !turn.text.startsWith("📍") && turn.text.split(/\s+/).length > 2 ? [turn.text] : [])).slice(-3).join(" ");
    // Yalnızca bina düzeyinde çözülmüş konum adrese yazılır (mahalle düzeyi eksik adres olur); yoksa "Konumumu kullan" kesin adresi getirir.
    const line = location?.source === "gps" && location.precise && location.line ? [location.line, location.building].filter(Boolean).join(", ") : "";
    setOrder({ match, address: line ? `${line}, ` : "", note: stripContact(said).slice(0, BOOKING_NOTE_LIMIT), payment: payOptions.card ? "CARD" : "PAY_AT_DOOR" });
    drop("order");
    push({ kind: "text", text: t.order.ask }, { kind: "order" });
  }, [drop, location, payOptions.card, push, t, turns]);

  const finishOrder = useCallback(() => {
    if (!order) return;
    if (order.address.replace(/\s+/g, " ").trim().length < 10) { say(t.order.needAddress); return; }
    saveConversationalOrder(order.match.bookingHref, { address: order.address, note: order.note, paymentMethod: order.payment });
    handsFree.current = false;
    void speaker.speak(t.order.opening);
    router.push(order.match.bookingHref);
  }, [order, router, say, speaker, t]);

  const fillAddressFromLocation = useCallback(async () => {
    const result = await locate({ precise: true });
    if (!result?.line) return;
    const line = [result.line, result.building].filter(Boolean).join(", ");
    setOrder(current => current && { ...current, address: current.address.includes(result.line!) ? current.address : [line, current.address.trim()].filter(Boolean).join(", ") || `${line}, ` });
  }, [locate]);

  // ---- Konum ----
  /** "Konumumu kullan": GPS → ilçe ve mahalle; bekleyen soru varsa hemen en iyi ustayı arar. */
  const shareLocation = useCallback(async () => {
    const result = await locate();
    if (!result) return;
    const point = pointOf(result);
    const option = districtOf(result.district) ?? (point ? districtOf(nearestDistrictSlug(point)) : null);
    if (!option) { say(t.loc.errors.unavailable); return; }
    setDistrictName(option.name);
    setPlaceOpen(false);
    drop("ask-location");
    if (!pending) return;
    push({ kind: "user", text: `📍 ${[result.area, option.name].filter(Boolean).join(", ")}` });
    const message = pending; setPending(null);
    void ask(message, option.name, point);
  }, [ask, districtOf, drop, locate, pending, push, say, setDistrictName, t]);

  // İzin daha önce verildiyse konum sessizce yenilenir (en fazla yarım saatte bir); yeni izin penceresi açılmaz.
  useEffect(() => {
    let alive = true;
    const saved = location;
    if (saved?.source === "manual" || (saved && Date.now() - saved.at < 30 * 60_000)) return;
    void locationPermissionGranted().then(granted => (granted && alive ? locateCustomer() : null)).then(result => {
      if (!alive || !result || typeof result === "string") return;
      const point = pointOf(result);
      const option = districtOf(result.district) ?? (point ? districtOf(nearestDistrictSlug(point)) : null);
      if (option) setDistrictName(option.name);
    });
    return () => { alive = false; };
    // Yalnızca açılışta bir kez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useCallback((raw: string) => {
    const typed = raw.replace(/\s+/g, " ").trim().slice(0, 600);
    const withPhoto = Boolean(photoRef.current) && !expect;
    const text = typed || (withPhoto ? t.photoAsk : "");
    if (!text || busy) return;
    trackProductFunnel("ai_diagnosis_started", { district: districtName || null, source: withPhoto ? "photo" : "text" });
    speaker.stop();
    setDraft("");
    const last = turns[turns.length - 1];
    // Kod kişisel bilgidir: sohbette yıldızlı görünür.
    push({ kind: "user", text: expect === "code" ? "••••••" : withPhoto ? `📷 ${text}` : text });
    if (expect) { void handleUstaAnswer(text); return; }
    // Sohbette sipariş: "onayla" son adıma geçer; adrese benzeyen metin adres olur; başka bir şey yeni soru sayılır.
    if (order) {
      const command = voiceCommand(text, ["confirm", "stop"]);
      if (command === "confirm") { finishOrder(); return; }
      if (command === "stop") { handsFree.current = false; say(t.voice.stopped); return; }
      if (looksLikeAddress(text)) { setOrder(current => current && { ...current, address: text.slice(0, 300) }); say(t.order.gotAddress); return; }
      setOrder(null); drop("order");
    }
    // Kısa sesli/yazılı komutlar: son karta göre.
    if (last?.kind === "result") {
      const command = voiceCommand(text, ["confirm", "change", "more", "stop"]);
      if (command === "confirm") { startOrder(last.best); return; }
      if (command === "change") { handsFree.current = false; router.push(changeHref(last.best.bookingHref)); return; }
      if (command === "more") { setExpanded(last.id); return; }
      if (command === "stop") { handsFree.current = false; say(t.voice.stopped); return; }
    }
    if (last?.kind === "ask-location") {
      const option = named(text, districts);
      if (option) { chooseDistrict(option, false); return; }
      const command = voiceCommand(text, ["locate", "confirm", "stop"]);
      if (command === "locate" || command === "confirm") { void shareLocation(); return; }
      if (command === "stop") { handsFree.current = false; return; }
    }
    if (last?.kind === "ask-district" || last?.kind === "ask-category") {
      const option = named(text, last.kind === "ask-district" ? districts : categories);
      if (option) { if (last.kind === "ask-district") chooseUstaDistrict(option); else chooseCategory(option); return; }
    }
    if (detectAssistantIntent(text)?.action.type === "provider_application") { void startUsta(); return; }
    // "Ödeme nasıl?", "kapı kodu ne?" gibi sorular için ilçe sorulmaz; cevap doğrudan gelir.
    if (locale === "tr" && !withPhoto && isPlatformQuestion(text)) { void ask(text, districtName ?? ""); return; }
    // "Usta bul" gibi işi söylemeyen istek: önce ilçe sorulmaz, iş dokunmalık seçeneklerle sorulur (iki dokunuşta usta).
    if (!withPhoto && detectAssistantIntent(text)?.action.type === "find_provider") { push({ kind: "text", text: t.jobAsk }, { kind: "ask-job" }); return; }
    if (!districtName) {
      setPending(text);
      push({ kind: "text", text: t.loc.ask }, { kind: "ask-location" });
      // İzin zaten verildiyse beklemeden konumu kullan.
      void locationPermissionGranted().then(granted => { if (granted) void shareLocationRef.current(); });
      return;
    }
    void ask(text, districtName);
    // handleUstaAnswer her çizimde yeniden oluşur; güncel `expect` ile çağrılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, busy, categories, districtName, districts, drop, expect, finishOrder, order, push, router, say, speaker, startOrder, startUsta, t, turns]);

  // shareLocation `send`den sonra tanımlı bekleyen soruyu kullanır; en güncel hâli ref'ten çağrılır.
  const shareLocationRef = useRef(shareLocation);
  useEffect(() => { shareLocationRef.current = shareLocation; }, [shareLocation]);

  const dictation = useSpeechDictation(useCallback((text: string) => send(text), [send]), setDraft, { lang: speechLang(locale), locale });
  const startListening = useRef(dictation.start);
  useEffect(() => { startListening.current = dictation.start; }, [dictation.start]);

  /** Müşteri ilçeyi elle seçti (konum yerine): bekleyen soru bu ilçede aranır. */
  function chooseDistrict(option: Option, echo = true) {
    drop("ask-location");
    setPlaceOpen(false);
    setManualDistrict(foldPlace(option.name));
    setDistrictName(option.name);
    if (!pending) return;
    if (echo) push({ kind: "user", text: option.name });
    const message = pending; setPending(null);
    void ask(message, option.name, null);
  }

  function chooseUstaDistrict(option: Option) {
    drop("ask-district");
    push({ kind: "user", text: option.name });
    usta.current.district = option;
    say(t.usta.name);
    setExpect("name");
  }

  function chooseCategory(option: Option) {
    drop("ask-category");
    usta.current.category = option;
    push({ kind: "user", text: option.name }, { kind: "text", text: t.usta.where }, { kind: "ask-district", purpose: "usta" });
  }

  async function pickPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (!file.type.startsWith("image/")) throw new Error("type");
      const resized = await resizeImage(file);
      if (!/^image\/(jpeg|png|webp)$/.test(resized.type) || resized.size > 7 * 1024 * 1024) throw new Error("type");
      setPhoto(resized);
    } catch {
      say(t.photoFailed);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(draft);
  }

  function reset() {
    handsFree.current = false; speaker.stop();
    setTurns([]); setPending(null); setDraft(""); setExpect(null); setExpanded(null); setOrder(null); usta.current = {};
  }

  /** Fuwi konuşurken noktaya dokununca (ChatGPT'deki gibi) susar ve hemen seni dinler. */
  function interrupt() {
    handsFree.current = true;
    speaker.stop();
    dictation.start();
  }

  /** Mikrofon: dokununca eller serbest sesli sohbet başlar; yeniden dokununca durur. */
  function toggleMic() {
    if (dictation.listening) { handsFree.current = false; dictation.stop(); return; }
    handsFree.current = true;
    speaker.unlock();
    speaker.stop();
    dictation.start();
  }

  // ---- Sesli ajan: yeni Fuwi cevaplarını okur, soru sorduysa yeniden dinler ----
  const spokenUpTo = useRef(0);
  const speechPlan = useRef(0);
  const speakRef = useRef(speaker.speak);
  useEffect(() => { speakRef.current = speaker.speak; }, [speaker.speak]);
  useEffect(() => {
    const fresh = turns.filter(turn => turn.id > spokenUpTo.current);
    if (!fresh.length || busy) return;
    spokenUpTo.current = turns[turns.length - 1].id;
    if (!handsFree.current) return;
    const last = fresh[fresh.length - 1];
    if (last.kind === "user") return;
    const lines = fresh.flatMap(turn => {
      if (turn.kind === "text" || turn.kind === "emergency") return [turn.text];
      if (turn.kind === "services") return [turn.title];
      if (turn.kind === "ask-location") return [t.voice.locationHint];
      if (turn.kind === "result") {
        const best = turn.best;
        return [turn.title, best.inWindow === false ? t.voice.windowMissed : "", `${best.providerName}. ${best.when}. ${Math.round(best.priceMinor / 100)} ${t.voice.currency}.`,
          best.distance ? distanceIn(locale, best.distance.meters, best.distance.approx).replace(/~/g, "") : "", t.voice.confirmHint];
      }
      return [];
    }).filter(Boolean);
    const listenAfter = (last.kind === "text" && !last.link) || last.kind === "ask-location" || last.kind === "result" || last.kind === "order" || last.kind === "ask-district" || last.kind === "ask-category" || last.kind === "ask-job";
    // Yeni bir cevap gelirse önceki planın "sonra dinle" adımı iptal olur.
    const plan = ++speechPlan.current;
    void speakRef.current(lines.join(" ")).then(() => {
      if (plan === speechPlan.current && handsFree.current && listenAfter) startListening.current();
    });
  }, [busy, locale, t, turns]);

  const locatedDistrict = districtOf(location?.district);
  const placeLabel = districtName ? [location?.source === "gps" && locatedDistrict?.name === districtName ? location.area : null, districtName].filter(Boolean).join(", ") : "";

  const listening = dictation.listening;
  const micLabel = listening ? t.micStop : t.micStart;
  const hint = listening ? t.listening : dictation.transcribing ? t.transcribing : dictation.error || t.hint;
  const placeholders = t.usta.placeholders;

  // KVKK silme hakkı: giriş yapmış kullanıcının sunucudaki Fuwi sohbetleri kalıcı silinir; misafir sohbeti zaten kaydedilmez.
  const deleteHistory = async () => {
    if (!window.confirm(t.deleteHistoryConfirm)) return;
    try {
      const response = await fetch("/api/ai-assistant/history", { method: "DELETE" });
      if (response.status === 401) { say(t.historyDeleteSignIn); return; }
      if (!response.ok) { say(t.historyDeleteFailed); return; }
      reset();
      window.setTimeout(() => say(t.historyDeleted), 0);
    } catch { say(t.historyDeleteFailed); }
  };

  const composer = (
    <form className="fuwi-composer" onSubmit={submit} role="search" aria-label={t.search}>
      <label className="sr-only" htmlFor="fuwi-input">{expect ? placeholders[expect] : t.input}</label>
      <input id="fuwi-input" dir="auto" value={draft} onChange={event => { if (handsFree.current) { handsFree.current = false; speaker.stop(); } setDraft(event.target.value); }} placeholder={expect ? placeholders[expect] : chatting ? t.placeholderChat : t.placeholderIdle} autoComplete={expect === "code" ? "one-time-code" : expect === "phone" ? "tel" : expect === "name" ? "name" : "off"}
        inputMode={expect === "code" ? "numeric" : expect === "phone" ? "tel" : "text"} enterKeyHint="send" maxLength={600} disabled={busy} />
      {!expect && (photo && photoUrl ? (
        <button type="button" className="fuwi-mini-photo has-photo" aria-label={t.photoRemove} title={t.photoRemove} onClick={() => setPhoto(null)} disabled={busy}>
          {/* eslint-disable-next-line @next/next/no-img-element -- yerel önizleme (blob:), optimize edilecek uzak görsel değil */}
          <img src={photoUrl} alt="" /><X size={12} aria-hidden className="fuwi-photo-x" />
        </button>
      ) : (
        <label className="fuwi-mini-photo" aria-label={t.photo} title={t.photo} data-disabled={busy || undefined}>
          <input type="file" accept="image/*" className="sr-only" onChange={event => void pickPhoto(event)} disabled={busy} />
          <Camera size={18} aria-hidden />
        </label>
      ))}
      {chatting && dictation.supported && !expect && (
        <button type="button" className="fuwi-mini-mic" aria-label={micLabel} aria-pressed={listening} onClick={toggleMic} disabled={busy || dictation.transcribing}>
          {listening ? <Square size={16} aria-hidden /> : <Mic size={18} aria-hidden />}
        </button>
      )}
      <button type="submit" className="fuwi-send" aria-label={t.send} disabled={busy || (!draft.trim() && !(photo && !expect))}><ArrowRight size={20} aria-hidden /></button>
    </form>
  );
  // KVKK aydınlatma: fotoğraf eklendiğinde nereye gittiği tek satırla söylenir.
  const photoNotice = photo && !expect ? <p className="fuwi-photo-notice" role="note">{t.photoNotice}</p> : null;

  if (!chatting) {
    return (
      <section className="fuwi-entry" aria-labelledby="fuwi-title" lang={locale} dir={dir}>
        <LangSwitch locale={locale} onChange={setLocale} label={t.language} />
        <div className="fuwi-stage">
          <h1 id="fuwi-title">{t.title}</h1>
          {dictation.supported ? (
            <button type="button" className="fuwi-dot-button" aria-label={micLabel} aria-pressed={listening} onClick={toggleMic} disabled={dictation.transcribing}>
              <FuwiDot state={dictation.transcribing ? "thinking" : listening ? "listening" : "idle"} />
            </button>
          ) : null}
          <p className="fuwi-hint" aria-live="polite">{listening && draft ? `“${draft}”` : dictation.supported ? hint : t.noVoice}</p>
        </div>
        <div className="fuwi-dock">
          {composer}{photoNotice}
          <div className="fuwi-chips">
            {t.quick.map(item => <button type="button" key={item.label} onClick={() => send(item.message)}>{item.label}</button>)}
            <button type="button" className="is-usta" onClick={() => send(t.ustaMessage)}>{t.ustaChip}</button>
          </div>
          <button type="button" className="fuwi-place is-button" aria-expanded={placeOpen} onClick={() => setPlaceOpen(open => !open)}>
            <MapPin size={14} aria-hidden /> {placeLabel || t.loc.use}
          </button>
          {placeOpen && <LocationPicker t={t} districts={districts} locating={locating} error={locError} onLocate={() => void shareLocation()} onPick={chooseDistrict} />}
        </div>
      </section>
    );
  }

  return (
    <section className="fuwi-entry is-chat" aria-label={t.chat} lang={locale} dir={dir}>
      <div className="fuwi-chat-head">
        <button type="button" className="fuwi-back" onClick={reset} aria-label={t.restart}><ArrowLeft size={20} aria-hidden /></button>
        <strong>Fuwi</strong>
        <div className="fuwi-head-tools">
          {districtName ? <button type="button" className="fuwi-place is-button" onClick={() => { if (!turns.some(turn => turn.kind === "ask-location")) push({ kind: "ask-location" }); }} aria-label={`${t.loc.change}: ${placeLabel}`}><MapPin size={14} aria-hidden /> {placeLabel}</button> : null}
          <button type="button" className="fuwi-voice" aria-label={t.deleteHistory} title={t.deleteHistory} onClick={() => void deleteHistory()} disabled={busy}><Trash2 size={18} aria-hidden /></button>
          {speaker.supported && (
            <button type="button" className="fuwi-voice" aria-pressed={speaker.enabled} aria-label={speaker.enabled ? t.voice.mute : t.voice.unmute} title={speaker.enabled ? t.voice.mute : t.voice.unmute} onClick={() => speaker.setEnabled(!speaker.enabled)}>
              {speaker.enabled ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
            </button>
          )}
        </div>
      </div>
      <div className="fuwi-log" ref={log} role="log" aria-live="polite" aria-busy={busy}>
        {turns.map(turn => (
          <TurnView key={turn.id} turn={turn} districts={districts} categories={categories} busy={busy} t={t} locale={locale}
            expanded={expanded === turn.id} onToggleMore={() => setExpanded(current => (current === turn.id ? null : turn.id))} onSort={key => setTurns(current => current.map(item => (item.id === turn.id && item.kind === "result" ? { ...item, sort: key } : item)))}
            locating={locating} locError={locError} onLocate={() => void shareLocation()} onPickDistrict={chooseDistrict}
            onDistrict={chooseUstaDistrict} onCategory={chooseCategory} onJob={send} onConsent={() => void submitApplication()}
            onDocsSent={async () => { drop("usta-docs"); say(t.usta.docsSent); const state = await getUstaState(); if (state.signedIn) faceStep(state); }}
            onBook={startOrder} order={order} onOrderChange={patch => setOrder(current => current && { ...current, ...patch })} onOrderGo={finishOrder} onOrderLocate={() => void fillAddressFromLocation()} payOptions={payOptions} />
        ))}
        {busy || dictation.transcribing ? (
          <div className="fuwi-presence" role="status"><FuwiDot state="thinking" size="inline" /><span className="sr-only">{dictation.transcribing ? t.transcribing : t.thinking}</span></div>
        ) : listening ? (
          <button type="button" className="fuwi-presence is-live" onClick={toggleMic} aria-label={t.micStop}><FuwiDot state="listening" size="inline" /><span dir="auto">{draft ? `“${draft}”` : t.listeningShort}</span></button>
        ) : speaker.speaking ? (
          <button type="button" className="fuwi-presence is-live" onClick={interrupt} aria-label={t.voice.interrupt}><FuwiDot state="speaking" size="inline" /><span>{t.voice.interrupt}</span></button>
        ) : null}
      </div>
      {composer}{photoNotice}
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

/** Hizmet bağlantısına seçili ilçeyi ekler (sipariş sayfası ilçeyi ve konumu yeniden sormasın). */
function withDistrict(href: string, district: string) {
  if (!district || /[?&]district=/.test(href)) return href;
  return `${href}${href.includes("?") ? "&" : "?"}district=${encodeURIComponent(district)}`;
}

/** Sonuç kartındaki "Değiştir": aynı usta ve paket, saat seçimi açık. */
function changeHref(bookingHref: string) {
  return bookingHref.replace(/([?&])slot=[^&]*&?/, "$1").replace(/[?&]$/, "");
}

/** Konum seçimi: "Konumumu kullan" (önerilen) ya da ilçe arama. */
function LocationPicker({ t, districts, locating, error, onLocate, onPick }: {
  t: FuwiText; districts: Option[]; locating: boolean; error: LocateError | null; onLocate: () => void; onPick: (option: Option) => void;
}) {
  const [filter, setFilter] = useState("");
  const needle = fold(filter.trim());
  const list = needle ? districts.filter(option => fold(option.name).includes(needle)) : districts.slice(0, 8);
  return (
    <div className="fuwi-locate">
      <button type="button" className="fuwi-primary is-locate" onClick={onLocate} disabled={locating}>
        {locating ? <Loader2 className="fuwi-spin" size={18} aria-hidden /> : <LocateFixed size={18} aria-hidden />} {locating ? t.loc.locating : t.loc.use}
      </button>
      {error ? <p className="fuwi-doc-note" role="alert">{t.loc.errors[error]}</p> : null}
      <p className="fuwi-locate-or">{t.loc.orPick}</p>
      <div className="fuwi-options">
        {list.slice(0, 12).map(option => <button type="button" key={option.id} onClick={() => onPick(option)}>{option.name}</button>)}
        <label className="fuwi-filter"><span className="sr-only">{t.districtSearch}</span><input value={filter} onChange={event => setFilter(event.target.value)} placeholder={t.districtSearch} /></label>
      </div>
      <p className="fuwi-card-note">{t.loc.privacy}</p>
    </div>
  );
}

function TurnView({ turn, districts, categories, busy, t, locale, expanded, onToggleMore, onSort, locating, locError, onLocate, onPickDistrict, onDistrict, onCategory, onJob, onConsent, onDocsSent, onBook, order, onOrderChange, onOrderGo, onOrderLocate , payOptions}: {
  turn: Turn; districts: Option[]; categories: Option[]; busy: boolean; t: FuwiText; locale: FuwiLocale;
  expanded: boolean; onToggleMore: () => void; onSort: (key: SortKey) => void; locating: boolean; locError: LocateError | null; onLocate: () => void; onPickDistrict: (option: Option) => void;
  onDistrict: (option: Option) => void; onCategory: (option: Option) => void; onJob: (message: string) => void; onConsent: () => void; onDocsSent: () => void;
  onBook: (match: Match) => void; order: OrderForm | null; onOrderChange: (patch: Partial<Omit<OrderForm, "match">>) => void; onOrderGo: () => void; onOrderLocate: () => void; payOptions: PayOptions;
}) {
  const [filter, setFilter] = useState("");
  switch (turn.kind) {
    case "user":
      return <p className="fuwi-bubble is-user" dir="auto">{turn.text}</p>;
    case "text":
      return <div className="fuwi-line"><p dir="auto"><RevealText text={turn.text} /></p>{turn.link && <Link className="fuwi-link" href={turn.link.href}>{turn.link.label} <ArrowRight size={16} aria-hidden /></Link>}</div>;
    case "feedback":
      return <FuwiFeedback meta={turn.meta} />;
    case "emergency":
      // Doğal gaz kokusunda doğru numara 187'dir (metin de onu söyler); 112 yine ikinci seçenek olarak durur.
      return <div className="fuwi-emergency" role="alert"><p>{turn.text}</p>{/\b187\b/.test(turn.text) && <a href="tel:187"><Phone size={18} aria-hidden /> {t.call187}</a>}<a href="tel:112" className={/\b187\b/.test(turn.text) ? "is-secondary" : undefined}><Phone size={18} aria-hidden /> {t.call112}</a></div>;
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
    case "ask-job":
      return <div className="fuwi-options">{t.jobs.map(item => <button type="button" key={item.label} disabled={busy} onClick={() => onJob(item.message)}>{item.label}</button>)}</div>;
    case "ask-district": {
      const needle = fold(filter.trim());
      const list = needle ? districts.filter(option => fold(option.name).includes(needle)) : districts.slice(0, 8);
      return (
        <div className="fuwi-options">
          {list.slice(0, 12).map(option => <button type="button" key={option.id} onClick={() => onDistrict(option)}>{option.name}</button>)}
          <label className="fuwi-filter"><span className="sr-only">{t.districtSearch}</span><input value={filter} onChange={event => setFilter(event.target.value)} placeholder={t.districtSearch} /></label>
        </div>
      );
    }
    case "ask-location":
      return <LocationPicker t={t} districts={districts} locating={locating} error={locError} onLocate={onLocate} onPick={onPickDistrict} />;
    case "services":
      return (
        <div className="fuwi-line">
          <p>{turn.title}</p>
          <div className="fuwi-rows">{turn.services.map(service => <Link key={service.id} href={service.href}><span>{service.name}</span>{service.startingPriceMinor ? <small>{t.priceFrom(money(service.startingPriceMinor))}</small> : null}<ArrowRight size={16} aria-hidden /></Link>)}</div>
        </div>
      );
    case "order": {
      if (!order) return null;
      const m = order.match;
      return (
        <form className="fuwi-order" aria-label={t.order.title} onSubmit={event => { event.preventDefault(); onOrderGo(); }}>
          <h2>{t.order.title}</h2>
          <p className="fuwi-order-sum">{m.providerName} · {m.when} · {money(m.priceMinor)}</p>
          <label>{t.order.address}<textarea dir="auto" rows={2} value={order.address} maxLength={300} placeholder={t.order.addressHint} autoComplete="street-address" onChange={event => onOrderChange({ address: event.target.value })} /></label>
          <button type="button" className="fuwi-order-locate" onClick={onOrderLocate} disabled={locating}><LocateFixed size={16} aria-hidden /> {t.order.useHere}</button>
          <fieldset><legend>{t.order.pay}</legend>
            {payOptions.card && <label><input type="radio" name="fuwi-pay" checked={order.payment === "CARD"} onChange={() => onOrderChange({ payment: "CARD" })} /> {t.order.payCard}</label>}
            {payOptions.payAtDoor && <label><input type="radio" name="fuwi-pay" checked={order.payment === "PAY_AT_DOOR"} onChange={() => onOrderChange({ payment: "PAY_AT_DOOR" })} /> {t.order.payDoor}</label>}
          </fieldset>
          <label>{t.order.note}<textarea dir="auto" rows={2} value={order.note} maxLength={BOOKING_NOTE_LIMIT} onChange={event => onOrderChange({ note: event.target.value })} /><small>{t.order.noteHint}</small></label>
          <p className="fuwi-card-note">{t.order.legal}</p>
          <button type="submit" className="fuwi-primary" disabled={busy}>{t.order.go}</button>
        </form>
      );
    }
    case "result": {
      const all = [turn.best, ...turn.others];
      const sorted = turn.sort ? sortMatches(all, turn.sort) : all;
      const best = sorted[0];
      const others = sorted.slice(1);
      const change = changeHref(best.bookingHref);
      const sortKeys: SortKey[] = ["soon", "price", ...(all.some(match => match.distance) ? ["distance" as const] : []), ...(all.some(match => match.rating) ? ["rating" as const] : [])];
      return (
        <div className="fuwi-result">
          <h2>{turn.title}</h2>
          {best.inWindow === false ? <p className="fuwi-window-note">{t.voice.windowMissed}</p> : null}
          {all.length > 1 && (
            <div className="fuwi-sort" role="group" aria-label={t.sortBy}>
              {sortKeys.map(key => <button key={key} type="button" className={(turn.sort ?? "soon") === key ? "is-active" : undefined} aria-pressed={(turn.sort ?? "soon") === key} onClick={() => onSort(key)}>{t.sort[key]}</button>)}
            </div>
          )}
          {best.overBudget ? <p className="fuwi-window-note">{t.overBudget}</p> : null}
          <article className="fuwi-card" aria-label={t.suggested(best.providerName)}>
            <div className="fuwi-card-top">
              {best.profileImageUrl ? <span className="fuwi-avatar" style={{ backgroundImage: `url(${JSON.stringify(best.profileImageUrl)})` }} aria-hidden /> : <span className="fuwi-avatar" aria-hidden>{initials(best.providerName)}</span>}
              <div><Link className="fuwi-provider-link" href={`/providers/${best.providerId}`}>{best.providerName}</Link><span>{[best.variantName || best.serviceName, best.rating ? `★ ${numberIn(locale, best.rating)}` : null].filter(Boolean).join(" · ")}</span>
                {best.distance ? <span className="fuwi-distance"><MapPin size={13} aria-hidden /> {distanceIn(locale, best.distance.meters, best.distance.approx)}</span> : null}</div>
            </div>
            {best.reasons.length ? <p className="fuwi-reasons">{best.reasons.join(" · ")}</p> : null}
            <dl className="fuwi-facts">
              <div><dt className="sr-only">{t.time}</dt><dd><Clock3 size={18} aria-hidden /> {best.when}</dd><Link href={change}>{t.change}</Link></div>
              <div><dt className="sr-only">{t.price}</dt><dd>{money(best.priceMinor)}</dd><span>{best.diagnostic ? t.diagnosticNote : t.payNote}</span></div>
            </dl>
            <button type="button" className="fuwi-primary" onClick={() => onBook(best)}>{t.confirm}</button>
          </article>
          {others.length > 0 && (
            <div className="fuwi-more">
              <button type="button" aria-expanded={expanded} onClick={onToggleMore}>{t.more(others.length)} <ChevronDown size={18} aria-hidden /></button>
              {expanded && <div className="fuwi-rows">{others.map(match => <Link key={match.offerId} href={match.bookingHref}><span>{match.providerName}<small>{[match.when, match.rating ? `★ ${numberIn(locale, match.rating)}` : null, match.distance ? distanceIn(locale, match.distance.meters, match.distance.approx) : null].filter(Boolean).join(" · ")}</small></span><small>{money(match.priceMinor)}</small><ArrowRight size={16} aria-hidden /></Link>)}</div>}
            </div>
          )}
        </div>
      );
    }
  }
}
