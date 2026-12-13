import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DemoBanner } from "@/components/brand";
import { DistrictPicker } from "@/components/DistrictPicker";
import { Icon, Message, Row, Txt } from "@/components/ui";
import { listOrders, statusText } from "@/lib/commerce";
import { errorText } from "@/lib/api";
import { clock, money } from "@/lib/format";
import type { FuwiTurn } from "@/lib/fuwi";
import { providerIntent } from "@/lib/fuwi-local";
import { HOME_TEXT, intlCode, LANGS, proIntentIntl, rating, rtl, useLang, voiceCommand, type FuwiLang, type HomeText } from "@/lib/lang";
import { distanceText, foldPlace, locate, locationAlreadyAllowed, pointOf, setManualDistrict, useCustomerLocation, type GeoPoint } from "@/lib/location";
import { askMatch, slotLabel, type Match, type MatchReply } from "@/lib/match";
import { speak, stopSpeaking, useSpeakerPref, useSpeaking } from "@/lib/speaker";
import { FuwiDot } from "@/components/FuwiDot";
import type { Order } from "@/lib/types";
import { useVoice } from "@/lib/voice";
import { useAuth } from "@/store/auth";
import { useBooking } from "@/store/booking";
import { useCatalog } from "@/store/catalog";
import { useDemoOrders } from "@/store/demoOrders";
import { colors, fonts, shadow } from "@/theme";

// Ana ekran = Fuwi tek giriş: "Ne lazım?" Yaz ya da söyle; Fuwi hizmeti bulur ve ilçene hizmet veren
// ustalardan en yakın saati, puanı ve fiyatı en iyi olanı tek kartta sunar. "Onayla" doğrudan ödemeye geçer.
// Dil: Türkçe (varsayılan), English, العربية, Русский — ses tanıma, yapay zekâ yanıtı ve metinler aynı dilde.
// Konum (Getir / Uber kalıbı): "Konumumu kullan" ilçeyi ve sokağı bulur; ustalar yakınlığa göre de sıralanır, kartta
// "1,2 km · ~5 dk" görünür. Sesli ajan: mikrofonla başlayan sohbette Fuwi cevabı sesli okur, soru sorduysa yeniden
// dinler; sonuç kartında "onayla", "değiştir", "diğer" komutlarını anlar. Sesli yanıt tek dokunuşla kapatılır.

type TurnBody = { kind: "user"; text: string } | { kind: "ask-location" } | MatchReply;
type Turn = { id: number } & TurnBody;

function LangSwitch({ lang, onChange, label }: { lang: FuwiLang; onChange: (lang: FuwiLang) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", alignSelf: "center", padding: 3, gap: 2, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}>
      {LANGS.map((l) => {
        const on = l.code === lang;
        return (
          <Pressable key={l.code} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={l.name} onPress={() => onChange(l.code)} hitSlop={4}
            style={{ minWidth: 44, height: 36, paddingHorizontal: 10, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.navy : "transparent" }}>
            <Txt size={13} w={700} color={on ? "#FFFFFF" : colors.muted}>{l.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Home() {
  const router = useRouter();
  const { catalog, status, load } = useCatalog();
  const session = useAuth((s) => s.session);
  const booking = useBooking();
  const { lang, setLang } = useLang();
  const t = HOME_TEXT[lang];
  const dir = rtl(lang);
  const [picker, setPicker] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [remoteActive, setActive] = useState<Order | null>(null);
  const { location, locating, error: locError } = useCustomerLocation();
  const voiceOn = useSpeakerPref((s) => s.enabled);
  const setVoiceOn = useSpeakerPref((s) => s.setEnabled);
  const speaking = useSpeaking((s) => s.speaking);
  const [expanded, setExpanded] = useState<number | null>(null);
  /** Mikrofonla başlayan sohbet: Fuwi sesli cevaplar ve gerektiğinde yeniden dinler. Yazmaya geçilince kapanır. */
  const handsFree = useRef(false);
  const demoActive = useDemoOrders((s) => s.orders.find((o) => ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(o.status)) ?? null);
  const active = catalog?.demo ? demoActive : remoteActive;
  const nextId = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);
  const chatting = turns.length > 0;
  const district = catalog?.districts.find((d) => d.id === booking.districtId) ?? null;
  const districtBySlug = useCallback((slug: string | null | undefined) => (slug ? catalog?.districts.find((d) => foldPlace(d.name) === slug) ?? null : null), [catalog]);
  const placeLabel = district ? [location?.source === "gps" && location.district === foldPlace(district.name) ? location.area : null, district.name].filter(Boolean).join(", ") : t.district;

  // İzin daha önce verildiyse konum sessizce yenilenir (en fazla yarım saatte bir); yeni izin penceresi açılmaz.
  useEffect(() => {
    if (!catalog || catalog.demo) return;
    const saved = useCustomerLocation.getState().location;
    if (saved?.source === "manual" || (saved && Date.now() - saved.at < 30 * 60_000)) return;
    let alive = true;
    void locationAlreadyAllowed().then((ok) => (ok && alive ? locate(false) : null)).then((result) => {
      if (!alive || !result || typeof result === "string") return;
      const found = districtBySlug(result.district);
      if (found) booking.setDistrict(found.id);
    });
    return () => { alive = false; };
  }, [catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  useFocusEffect(
    useCallback(() => {
      if (!session) { setActive(null); return; }
      listOrders()
        .then((orders) => setActive(orders.find((o) => ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(o.status)) ?? null))
        .catch(() => setActive(null));
    }, [session]),
  );

  const push = useCallback((...items: TurnBody[]) => {
    setTurns((current) => [...current, ...items.map((item) => ({ ...item, id: nextId.current++ }) as Turn)]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
  }, []);

  const history = (): FuwiTurn[] => turns.flatMap((t): FuwiTurn[] =>
    t.kind === "user" ? [{ role: "user", content: t.text }] : t.kind === "text" ? [{ role: "assistant", content: t.text }] : t.kind === "result" || t.kind === "services" ? [{ role: "assistant", content: t.title }] : [],
  ).slice(-6);

  async function ask(message: string, districtId: string, point?: GeoPoint | null) {
    if (!catalog) return;
    setBusy(true);
    try {
      const chosen = catalog.districts.find((d) => d.id === districtId);
      // Konum yalnızca seçili ilçeyle uyumluysa gönderilir (ustalara uzaklık için; sunucuda saklanmaz).
      const shared = point ?? (chosen && location?.district === foldPlace(chosen.name) ? pointOf(location) : null);
      const reply = await askMatch({ message, districtId, catalog, history: history(), lang, point: shared });
      if (reply.kind === "result") setExpanded(null);
      push(reply);
    } catch (e) {
      push({ kind: "text", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  function send(raw: string) {
    const text = raw.replace(/\s+/g, " ").trim().slice(0, 600);
    if (!text || busy) return;
    stopSpeaking();
    setDraft("");
    const last = turns[turns.length - 1];
    push({ kind: "user", text });
    // Kısa sesli/yazılı komutlar: son karta göre.
    if (last?.kind === "result") {
      const command = voiceCommand(text, ["confirm", "change", "more", "stop"]);
      if (command === "confirm") { handsFree.current = false; void speak(t.voice.opening, lang); confirm(last.best); return; }
      if (command === "change") { handsFree.current = false; confirm(last.best, true); return; }
      if (command === "more") { setExpanded(last.id); return; }
      if (command === "stop") { handsFree.current = false; push({ kind: "text", text: t.voice.stopped }); return; }
    }
    if (last?.kind === "ask-location") {
      const folded = foldPlace(text);
      const named = catalog?.districts.find((d) => foldPlace(d.name).length > 2 && folded.includes(foldPlace(d.name)));
      if (named) { pickDistrict(named.id, false); return; }
      const command = voiceCommand(text, ["locate", "confirm", "stop"]);
      if (command === "locate" || command === "confirm") { void shareLocationNow(); return; }
      if (command === "stop") { handsFree.current = false; return; }
    }
    // Usta adayı da aynı kutudan başlar: Fuwi başvurunun üç adımını (bilgiler, belgeler, Face ID) anlatır.
    // Usta başvurusu ayrı bir sohbette, adım adım sorularak yapılır.
    if (providerIntent(text) || proIntentIntl(text)) { router.push("/usta-ol"); return; }
    if (!district) {
      setPending(text);
      pendingRef.current = text;
      push({ kind: "text", text: t.loc.ask }, { kind: "ask-location" });
      // İzin zaten verildiyse beklemeden konumu kullan.
      void locationAlreadyAllowed().then((ok) => { if (ok) void shareLocationNow(); });
      return;
    }
    void ask(text, district.id);
  }

  const voice = useVoice((text, final) => { if (final) send(text); else setDraft(text); }, lang);
  const startListening = useRef(voice.start);
  useEffect(() => { startListening.current = voice.start; }, [voice.start]);

  // Bekleyen soru: konum izni penceresi ve GPS sürerken güncel değer ref'ten okunur.
  const pendingRef = useRef<string | null>(null);

  /** "Konumumu kullan": GPS → ilçe ve sokak; bekleyen soru varsa hemen en iyi ustayı arar. */
  async function shareLocationNow() {
    const result = await locate(true);
    if (typeof result === "string") return;
    const found = districtBySlug(result.district);
    if (!found) return;
    booking.setDistrict(found.id);
    setPicker(false);
    setTurns((current) => current.filter((turn) => turn.kind !== "ask-location"));
    const message = pendingRef.current;
    if (!message) return;
    pendingRef.current = null;
    setPending(null);
    push({ kind: "user", text: `📍 ${[result.area, found.name].filter(Boolean).join(", ")}` });
    void ask(message, found.id, pointOf(result));
  }

  function pickDistrict(id: string, echo = true) {
    booking.setDistrict(id);
    setPicker(false);
    const name = catalog?.districts.find((d) => d.id === id)?.name;
    if (name) setManualDistrict(foldPlace(name));
    const message = pendingRef.current ?? pending;
    if (message && name) {
      setTurns((current) => current.filter((t) => t.kind !== "ask-location"));
      if (echo) push({ kind: "user", text: name });
      pendingRef.current = null;
      setPending(null);
      void ask(message, id, null);
    }
  }

  /** Mikrofon: dokununca eller serbest sesli sohbet başlar; yeniden dokununca durur. */
  /** Fuwi konuşurken noktaya dokununca (ChatGPT'deki gibi) susar ve hemen seni dinler. */
  function interrupt() {
    handsFree.current = true;
    stopSpeaking();
    voice.start();
  }

  function toggleMic() {
    if (voice.listening) { handsFree.current = false; voice.stop(); return; }
    handsFree.current = true;
    stopSpeaking();
    voice.start();
  }

  // ---- Sesli ajan: yeni Fuwi cevaplarını okur, soru sorduysa yeniden dinler ----
  const spokenUpTo = useRef(0);
  const speechPlan = useRef(0);
  useEffect(() => {
    const fresh = turns.filter((turn) => turn.id > spokenUpTo.current);
    if (!fresh.length || busy) return;
    spokenUpTo.current = turns[turns.length - 1].id;
    if (!handsFree.current) return;
    const last = fresh[fresh.length - 1];
    if (last.kind === "user") return;
    const lines = fresh.flatMap((turn) => {
      if (turn.kind === "text" || turn.kind === "emergency") return [turn.text];
      if (turn.kind === "services") return [turn.title];
      if (turn.kind === "ask-location") return [t.voice.locationHint];
      if (turn.kind === "usta") return [t.ustaTitle];
      if (turn.kind === "result") {
        const best = turn.best;
        const away = best.distance ? distanceText(best.distance.meters, t.loc.unit, intlCode(lang)) : "";
        return [turn.title, best.inWindow === false ? t.voice.windowMissed : "", `${best.providerName}. ${best.slot ? slotLabel(best.slot.starts_at, new Date(), lang) : ""}. ${Math.round(best.priceMinor / 100)} ${t.voice.currency}.`, away, t.voice.confirmHint];
      }
      return [];
    }).filter(Boolean);
    const listenAfter = last.kind === "text" || last.kind === "ask-location" || last.kind === "result";
    const plan = ++speechPlan.current;
    void speak(lines.join(" "), lang).then(() => {
      if (plan === speechPlan.current && handsFree.current && listenAfter) startListening.current();
    });
  }, [busy, lang, t, turns]);

  function confirm(match: Match, change = false) {
    booking.start(match.serviceId, match.offerId);
    booking.setOffering(match.offerId);
    booking.setDistrict(match.districtId);
    // Konuşarak sipariş: müşterinin anlattığı ustaya not olur (iletişim bilgisi ayıklanır); adres boşsa konumdan başlar.
    const said = turns.flatMap((turn) => (turn.kind === "user" && !turn.text.startsWith("📍") && turn.text.split(/\s+/).length > 2 ? [turn.text] : [])).slice(-3).join(" ");
    const note = said.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "").replace(/(\+?\d[\d\s().-]{8,}\d)/g, "").replace(/\s{2,}/g, " ").trim();
    if (note) booking.setNote(note);
    if (!booking.address.trim() && location?.line) booking.setAddress(`${location.line}, `);
    if (change) { router.push("/randevu"); return; }
    booking.setSlot(match.slot);
    router.push("/odeme");
  }

  /** Usta profili; Fuwi'nin önerdiği saat profilde "Onayla" olarak hazır gelir. */
  function openProfile(match: Match) {
    router.push({ pathname: "/usta/[id]", params: { id: match.providerId, offer: match.offerId, district: match.districtId, ...(match.slot ? { slot: match.slot.starts_at, end: match.slot.ends_at } : {}) } });
  }

  function reset() {
    handsFree.current = false; stopSpeaking();
    setTurns([]); setPending(null); pendingRef.current = null; setDraft(""); setExpanded(null);
  }

  if (!catalog && status === "error") {
    return <SafeAreaView style={{ flex: 1 }}><Message icon="wifi-off" title={t.loadFailed} text={t.loadFailedText} action={t.retry} onAction={() => load(true)} /></SafeAreaView>;
  }

  const micLabel = voice.listening ? t.micStop : t.micStart;
  const presence = { alignSelf: "flex-start" as const, flexDirection: "row" as const, alignItems: "center" as const, gap: 12, minHeight: 48, paddingVertical: 8, paddingLeft: 9, paddingRight: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card };
  const picker2 = (
    <DistrictPicker visible={picker} districts={catalog?.districts ?? []} selectedId={booking.districtId} onSelect={(d) => pickDistrict(d.id)} onClose={() => setPicker(false)}
      title={t.district} searchLabel={t.pickDistrict}
      locate={catalog?.demo ? undefined : { label: t.loc.use, busyLabel: t.loc.locating, busy: locating, error: locError ? t.loc.errors[locError] : null, note: t.loc.privacy, onPress: () => void shareLocationNow() }} />
  );
  const hint = voice.listening ? t.listening : voice.transcribing ? t.transcribing : voice.error || t.hint;

  const composer = (
    <Row gap={8} style={{ height: 58, borderRadius: 29, paddingLeft: 20, paddingRight: 6, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, boxShadow: shadow.card }}>
      <TextInput
        value={draft}
        onChangeText={(value) => { if (handsFree.current) { handsFree.current = false; stopSpeaking(); } setDraft(value); }}
        onSubmitEditing={() => send(draft)}
        placeholder={chatting ? t.placeholderChat : t.placeholderIdle}
        placeholderTextColor={colors.muted}
        returnKeyType="send"
        maxLength={600}
        editable={!busy}
        accessibilityLabel={t.title}
        style={[{ flex: 1, minWidth: 0, fontFamily: fonts[400], fontSize: 16, color: colors.navy }, dir]}
      />
      {chatting && voice.supported ? (
        <Pressable accessibilityRole="button" accessibilityLabel={micLabel} onPress={toggleMic} disabled={busy || voice.transcribing}
          style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.cta, alignItems: "center", justifyContent: "center" }}>
          <Icon name={voice.listening ? "square" : "mic"} size={19} color="#FFFFFF" />
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel={t.send} onPress={() => send(draft)} disabled={busy || !draft.trim()}
        style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center", opacity: busy || !draft.trim() ? 0.45 : 1 }}>
        <Icon name="arrow-right" size={20} color="#FFFFFF" />
      </Pressable>
    </Row>
  );

  if (!chatting) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={{ flex: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt size={24} w={800} color={colors.orange} style={{ letterSpacing: -0.5 }}>FUWU</Txt>
              <Row gap={8}>
                <Pressable accessibilityRole="button" accessibilityLabel={t.pickDistrictA11y} onPress={() => setPicker(true)} hitSlop={6}
                  style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon name="map-pin" size={15} color={colors.orangeIcon} />
                  <Txt size={14} w={600} lines={1} style={{ maxWidth: 170 }}>{placeLabel}</Txt>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t.orders} onPress={() => router.push("/siparisler")} hitSlop={6}
                  style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="list" size={19} color={colors.navy} />
                </Pressable>
              </Row>
            </Row>

            {active ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Siparişin: ${statusText[active.status]}`} onPress={() => router.push({ pathname: "/siparis/[id]", params: { id: active.id } })}
                style={{ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.orange }} />
                <Txt size={14} w={700} style={{ flex: 1 }} lines={1}>{statusText[active.status]} · {clock(active.starts_at)}</Txt>
                <Icon name="chevron-right" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
            {catalog?.demo ? <View style={{ marginTop: 12 }}><DemoBanner text={t.demo} /></View> : null}

            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 30 }}>
              <LangSwitch lang={lang} onChange={setLang} label={t.language} />
              <Txt size={lang === "tr" ? 44 : 38} w={800} color={colors.navy} center style={{ letterSpacing: lang === "ar" ? 0 : -1.4, lineHeight: lang === "tr" ? 48 : 44 }}>{t.title}</Txt>
              {voice.supported ? (
                <Pressable accessibilityRole="button" accessibilityLabel={micLabel} accessibilityState={{ busy: voice.transcribing, selected: voice.listening }} onPress={toggleMic} disabled={voice.transcribing || !catalog}
                  style={{ width: 200, height: 200, alignItems: "center", justifyContent: "center" }}>
                  <FuwiDot state={voice.transcribing ? "thinking" : voice.listening ? "listening" : "idle"} />
                </Pressable>
              ) : null}
              <Txt size={15} color={colors.muted} center>{voice.listening && draft ? `“${draft}”` : voice.supported ? hint : t.noVoice}</Txt>
            </View>

            <View style={{ gap: 16 }}>
              {composer}
              <Row gap={8} style={{ justifyContent: "center", flexWrap: "wrap" }}>
                {t.quick.map((q) => (
                  <Pressable key={q.label} accessibilityRole="button" onPress={() => send(q.message)} disabled={!catalog}
                    style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, justifyContent: "center" }}>
                    <Txt size={14} w={600}>{q.label}</Txt>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" onPress={() => send(t.ustaMessage)}
                  style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.orange, backgroundColor: colors.card, justifyContent: "center" }}>
                  <Txt size={14} w={700} color={colors.orangeText}>{t.ustaChip}</Txt>
                </Pressable>
              </Row>
            </View>
          </View>
        </KeyboardAvoidingView>
        {picker2}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Row style={{ justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.restart} onPress={reset}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" }}>
            <Icon name="arrow-left" size={20} />
          </Pressable>
          <Txt size={16} w={800}>Fuwi</Txt>
          <Row gap={6}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t.loc.change}: ${placeLabel}`} onPress={() => setPicker(true)} hitSlop={6} style={{ minHeight: 44, maxWidth: 170, flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Icon name="map-pin" size={14} color={colors.orangeIcon} />
              <Txt size={13} w={600} color={colors.muted} lines={1}>{placeLabel}</Txt>
            </Pressable>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: voiceOn }} accessibilityLabel={voiceOn ? t.voice.mute : t.voice.unmute} onPress={() => setVoiceOn(!voiceOn)}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" }}>
              <Icon name={voiceOn ? "volume-2" : "volume-x"} size={18} color={voiceOn ? colors.navy : colors.muted} />
            </Pressable>
          </Row>
        </Row>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
          {turns.map((turn) => <TurnView key={turn.id} turn={turn} t={t} lang={lang} expanded={expanded === turn.id} onToggleMore={() => setExpanded((v) => (v === turn.id ? null : turn.id))}
            locating={locating} locError={locError ? t.loc.errors[locError] : null} onLocate={() => void shareLocationNow()} onDistrict={() => setPicker(true)} onConfirm={confirm} onProfile={openProfile} onUsta={() => router.push("/usta-ol")} onService={(id) => router.push({ pathname: "/hizmet/[id]", params: { id } })} />)}
          {busy || voice.transcribing ? (
            <View accessibilityRole="progressbar" accessibilityLabel={t.searching} style={{ alignSelf: "flex-start", paddingVertical: 8 }}><FuwiDot state="thinking" size={30} /></View>
          ) : voice.listening ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.micStop} onPress={toggleMic} style={presence}><FuwiDot state="listening" size={30} /><Txt size={15} style={[{ flexShrink: 1 }, dir]}>{draft ? `“${draft}”` : t.listening}</Txt></Pressable>
          ) : speaking ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t.voice.interrupt} onPress={interrupt} style={presence}><FuwiDot state="speaking" size={30} /><Txt size={15}>{t.voice.interrupt}</Txt></Pressable>
          ) : null}
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>{composer}</View>
      </KeyboardAvoidingView>
      {picker2}
    </SafeAreaView>
  );
}

function TurnView({ turn, t, lang, expanded, onToggleMore, locating, locError, onLocate, onDistrict, onConfirm, onProfile, onService, onUsta }: {
  turn: Turn; t: HomeText; lang: FuwiLang; expanded: boolean; onToggleMore: () => void; locating: boolean; locError: string | null; onLocate: () => void;
  onUsta: () => void; onDistrict: () => void; onConfirm: (m: Match, change?: boolean) => void; onProfile: (m: Match) => void; onService: (id: string) => void;
}) {
  const more = expanded;
  const dir = rtl(lang);
  const away = (m: Match) => (m.distance ? distanceText(m.distance.meters, t.loc.unit, intlCode(lang), m.distance.approx) : null);
  const when = (m: Match) => (m.slot ? slotLabel(m.slot.starts_at, new Date(), lang) : "");
  switch (turn.kind) {
    case "user":
      return <View style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: colors.navy, borderRadius: 20, borderBottomRightRadius: 6, paddingVertical: 12, paddingHorizontal: 16 }}><Txt color="#FFFFFF" style={dir}>{turn.text}</Txt></View>;
    case "text":
      return <Txt size={16} style={[{ lineHeight: 23 }, dir]}>{turn.text}</Txt>;
    case "usta":
      return (
        <View style={{ gap: 14, padding: 18, borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, boxShadow: shadow.card }}>
          <Txt size={18} w={800} style={dir}>{t.ustaTitle}</Txt>
          {(["user", "file-text", "smile"] as const).map((icon, i) => (
            <Row key={icon} gap={12}><Icon name={icon} size={17} color={colors.orangeIcon} /><Txt size={14} style={[{ flex: 1, lineHeight: 20 }, dir]}>{t.ustaSteps[i]}</Txt></Row>
          ))}
          <Pressable accessibilityRole="button" onPress={onUsta} style={({ pressed }) => ({ height: 54, borderRadius: 27, backgroundColor: colors.cta, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <Txt size={16} w={800} color="#FFFFFF">{t.ustaStart}</Txt>
          </Pressable>
        </View>
      );
    case "ask-location":
      return (
        <View style={{ gap: 10, padding: 16, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
          <Pressable accessibilityRole="button" accessibilityState={{ busy: locating }} onPress={onLocate} disabled={locating}
            style={({ pressed }) => ({ minHeight: 54, borderRadius: 27, backgroundColor: colors.cta, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            {locating ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="navigation" size={18} color="#FFFFFF" />}
            <Txt size={16} w={800} color="#FFFFFF">{locating ? t.loc.locating : t.loc.use}</Txt>
          </Pressable>
          {locError ? <Txt size={13} color={colors.danger} style={dir}>{locError}</Txt> : null}
          <Pressable accessibilityRole="button" onPress={onDistrict} style={{ minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Icon name="map-pin" size={16} color={colors.orangeIcon} /><Txt w={700}>{t.pickDistrict}</Txt>
          </Pressable>
          <Txt size={12} color={colors.muted} style={dir}>{t.loc.privacy}</Txt>
        </View>
      );
    case "emergency":
      return (
        <View style={{ gap: 12, padding: 16, borderRadius: 20, borderWidth: 2, borderColor: colors.danger, backgroundColor: colors.card }}>
          <Txt w={600} style={dir}>{turn.text}</Txt>
          <Pressable accessibilityRole="button" onPress={() => Linking.openURL("tel:112")} style={{ minHeight: 52, borderRadius: 26, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 }}>
            <Icon name="phone" size={18} color="#FFFFFF" /><Txt w={800} color="#FFFFFF">{t.call112}</Txt>
          </Pressable>
        </View>
      );
    case "services":
      return (
        <View style={{ gap: 10 }}>
          <Txt size={16} style={[{ lineHeight: 23 }, dir]}>{turn.title}</Txt>
          {turn.services.map((s) => (
            <Pressable key={s.id} accessibilityRole="button" onPress={() => onService(s.id)} style={{ minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Txt w={600} style={{ flex: 1 }}>{s.name}</Txt>
              {s.startingPriceMinor ? <Txt size={13} color={colors.muted}>{t.priceFrom(money(s.startingPriceMinor))}</Txt> : null}
              <Icon name="chevron-right" size={18} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      );
    case "result": {
      const best = turn.best;
      const facts = [best.variantName || best.serviceName, best.rating ? `★ ${rating(lang, best.rating)}` : null].filter(Boolean).join(" · ");
      const bestAway = away(best);
      return (
        <View style={{ gap: 12 }}>
          <Txt size={22} w={800} style={[{ letterSpacing: lang === "ar" ? 0 : -0.4, lineHeight: 28 }, dir]}>{turn.title}</Txt>
          {best.inWindow === false ? <Txt size={14} style={[{ padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }, dir]}>{t.voice.windowMissed}</Txt> : null}
          <View accessible accessibilityLabel={t.suggested(best.providerName, when(best), money(best.priceMinor))} style={{ backgroundColor: colors.card, borderWidth: 2, borderColor: colors.orange, borderRadius: 28, padding: 22, gap: 18, boxShadow: shadow.raised }}>
            <Pressable accessibilityRole="link" accessibilityLabel={t.openProfile(best.providerName)} accessibilityHint={t.profileHint} onPress={() => onProfile(best)} hitSlop={6}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, opacity: pressed ? 0.75 : 1 })}>
              {best.profileImageUrl ? <Image source={{ uri: best.profileImageUrl }} style={{ width: 60, height: 60, borderRadius: 30 }} contentFit="cover" />
                : <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }}><Txt size={20} w={800} color="#FFFFFF">{initials(best.providerName)}</Txt></View>}
              <View style={{ flex: 1, gap: 3 }}>
                <Txt size={21} w={800} lines={1} style={{ textDecorationLine: "underline", textDecorationColor: colors.line }}>{best.providerName}</Txt>
                <Txt size={14} color={colors.muted} lines={1}>{facts}</Txt>
                {bestAway ? <Row gap={4}><Icon name="map-pin" size={13} color={colors.orangeIcon} /><Txt size={13} w={700}>{bestAway}</Txt></Row> : null}
              </View>
              <Icon name="chevron-right" size={20} color={colors.muted} />
            </Pressable>
            {best.reasons.length ? <Txt size={13} w={700} color={colors.orangeText} style={dir}>{best.reasons.join(" · ")}</Txt> : null}
            <View style={{ borderTopWidth: 1, borderColor: colors.line }}>
              <Row style={{ justifyContent: "space-between", minHeight: 52, borderBottomWidth: 1, borderColor: colors.line }}>
                <Row gap={10}><Icon name="clock" size={18} color={colors.orangeIcon} /><Txt size={16} w={600}>{when(best)}</Txt></Row>
                <Pressable accessibilityRole="button" accessibilityLabel={t.changeTime} onPress={() => onConfirm(best, true)} hitSlop={8} style={{ minHeight: 44, justifyContent: "center" }}>
                  <Txt size={14} w={700}>{t.change}</Txt>
                </Pressable>
              </Row>
              <Row gap={12} style={{ justifyContent: "space-between", minHeight: 52 }}>
                <Txt size={16} w={600} style={{ flexShrink: 0 }}>{money(best.priceMinor)}</Txt>
                <Txt size={13} color={colors.muted} style={{ flexShrink: 1, textAlign: "right" }}>{t.payNote}</Txt>
              </Row>
            </View>
            <Pressable accessibilityRole="button" onPress={() => onConfirm(best)} style={({ pressed }) => ({ height: 58, borderRadius: 29, backgroundColor: colors.cta, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Txt size={17} w={800} color="#FFFFFF">{t.confirm}</Txt>
            </Pressable>
          </View>
          {turn.others.length ? (
            <View style={{ gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={onToggleMore}
                style={{ minHeight: 56, paddingHorizontal: 20, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Txt w={600}>{t.more(turn.others.length)}</Txt>
                <Icon name={more ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
              </Pressable>
              {more ? turn.others.map((m) => (
                <Pressable key={m.offerId} accessibilityRole="link" accessibilityLabel={t.openProfile(m.providerName)} onPress={() => onProfile(m)} style={{ minHeight: 60, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt w={700} lines={1}>{m.providerName}</Txt>
                    <Txt size={13} color={colors.muted}>{[when(m), m.rating ? `★ ${rating(lang, m.rating)}` : null, away(m)].filter(Boolean).join(" · ")}</Txt>
                  </View>
                  <Txt w={700}>{money(m.priceMinor)}</Txt>
                  <Icon name="chevron-right" size={18} color={colors.muted} />
                </Pressable>
              )) : null}
            </View>
          ) : null}
        </View>
      );
    }
    default:
      return null;
  }
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toLocaleUpperCase("tr")).join("");
}
