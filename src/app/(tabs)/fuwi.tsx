import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, Row, Txt } from "@/components/ui";
import { errorText } from "@/lib/api";
import { money } from "@/lib/format";
import { askFuwi, type FuwiTurn } from "@/lib/fuwi";
import { localFuwi, providerIntent, type FuwiAction, type FuwiReply } from "@/lib/fuwi-local";
import { HOME_TEXT, emergencyIntentIntl, proIntentIntl, rtl, turkishHint, useLang } from "@/lib/lang";
import { speak, stopSpeaking, useSpeaking } from "@/lib/speaker";
import { FuwiDot } from "@/components/FuwiDot";
import { useVoice } from "@/lib/voice";
import { VoiceButton } from "@/components/VoiceButton";
import { useCatalog } from "@/store/catalog";
import { colors, fonts, shadow } from "@/theme";

type Bubble =
  | { kind: "user"; text: string; image?: string }
  | { kind: "fuwi"; text: string; result?: FuwiReply }
  | { kind: "error"; text: string };

function reply(r: FuwiReply, meanwhile: string): string {
  const a = r.analysis;
  if (a.emergencyMessage) return a.emergencyMessage;
  const parts = [a.summary];
  if (a.safeFirstSteps?.length) parts.push(`${meanwhile} ${a.safeFirstSteps.slice(0, 2).join(" ")}`);
  return parts.filter(Boolean).join("\n\n");
}

export default function Fuwi() {
  const router = useRouter();
  const catalog = useCatalog((s) => s.catalog);
  const lang = useLang((s) => s.lang);
  const home = HOME_TEXT[lang];
  const t = home.chat;
  const dir = rtl(lang);
  const scroll = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ uri: string; mimeType: string } | null>(null);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [history, setHistory] = useState<FuwiTurn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const speaking = useSpeaking((s) => s.speaking);
  const { q, voice: voiceParam } = useLocalSearchParams<{ q?: string; voice?: string }>();
  // Sesli komut: konuşurken metin kutuya yazılır, cümle bitince Fuwi'ye gönderilir.
  const voice = useVoice((spoken, final) => { if (final) void send(spoken, true); else setText(spoken); }, lang);

  // Keşfet'ten "Fuwi'ye sor" ile gelindiyse soru kendiliğinden gönderilir; ana sayfadaki mikrofonla gelindiyse dinleme başlar.
  // Sekme açık kalsa da her gelişte uygulanır, sonra parametre temizlenir.
  useFocusEffect(useCallback(() => {
    if (q) { const asked = q; router.setParams({ q: undefined }); setTimeout(() => { void send(asked); }, 300); }
    if (voiceParam === "1") { router.setParams({ voice: undefined }); void voice.start(); }
  }, [q, voiceParam])); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, allowsEditing: false };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = res.canceled ? null : res.assets[0];
    if (asset) setImage({ uri: asset.uri, mimeType: asset.mimeType && /image\/(jpeg|png|webp)/.test(asset.mimeType) ? asset.mimeType : "image/jpeg" });
  };

  /** viaVoice: soru sesle sorulduysa cevap da sesli okunur (Hesabım'daki ses tercihi kapalı değilse). */
  const send = async (message = text, viaVoice = false) => {
    const msg = message.trim();
    if ((!msg && !image) || busy) return;
    stopSpeaking();
    // "Usta olmak istiyorum": başvuru sohbetine geçilir (bilgiler → belgeler → Face ID, tek tek).
    if (!image && (providerIntent(msg) || proIntentIntl(msg))) { setText(""); router.push("/usta-ol"); return; }
    const img = image;
    setText(""); setImage(null); setBusy(true);
    setBubbles((b) => [...b, { kind: "user", text: msg, image: img?.uri }]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      // Akış istekleri ("usta olmak istiyorum") ve demo modu cihazda yanıtlanır; arızalar yapay zekâya gider,
      // yapay zekâya ulaşılamazsa Fuwi yine cihazdaki kurallarla yönlendirir.
      let r: FuwiReply;
      const local = () => localFuwi(lang === "tr" ? msg : turkishHint(msg), catalog);
      if (!img && (catalog?.demo || providerIntent(msg) || proIntentIntl(msg))) r = local();
      else {
        try {
          const server = (await askFuwi({ message: msg || t.photoQuestion, image: img, history, conversationId, locale: lang })) as FuwiReply & { action?: { type?: string; label?: string } };
          const type = server.action?.type;
          r = { ...server, action: type === "provider_application" || type === "orders" ? { type, label: server.action?.label ?? t.openOrders } : undefined };
        } catch (e) {
          if (img) throw e;
          r = local();
        }
      }
      if (proIntentIntl(msg)) r = { ...r, action: { type: "provider_application", label: t.startApplication } };
      if (r.action) r = { ...r, action: { ...r.action, label: r.action.type === "provider_application" ? t.startApplication : r.action.type === "orders" ? t.openOrders : r.action.label } };
      // Cihazdaki kurallar ve yapay zekâya ulaşılamadığında gelen yanıt Türkçedir; başka dilde kalıp metin gösterilir.
      const localized = lang !== "tr" && r.degraded;
      const emergency = r.analysis.urgency === "emergency" || (lang !== "tr" && emergencyIntentIntl(msg));
      const answer = !localized && !(emergency && lang !== "tr" && !r.analysis.emergencyMessage) ? reply(r, t.meanwhile)
        : emergency ? home.emergency : r.action?.type === "provider_application" ? t.proReply : r.action?.type === "orders" ? t.ordersReply : r.services?.length ? t.found : home.followUp;
      setConversationId(r.conversationId);
      setHistory((h) => [...h, { role: "user" as const, content: msg }, { role: "assistant" as const, content: answer }].slice(-8));
      setBubbles((b) => [...b, { kind: "fuwi", text: answer, result: r }]);
      if (viaVoice) void speak(answer, lang);
    } catch (e) {
      setBubbles((b) => [...b, { kind: "error", text: errorText(e) }]);
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Row gap={12} style={{ paddingHorizontal: 20, paddingVertical: 12, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.lineSoft }}>
        <Pressable accessibilityRole="button" accessibilityLabel={speaking ? home.voice.interrupt : voice.listening ? home.micStop : home.micStart} onPress={() => { if (voice.listening) voice.stop(); else { stopSpeaking(); void voice.start(); } }} hitSlop={6}
          style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
          <FuwiDot size={26} state={busy || voice.transcribing ? "thinking" : voice.listening ? "listening" : speaking ? "speaking" : "idle"} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt size={16} w={700}>Fuwi AI</Txt>
          <Txt size={12} color={colors.muted} style={dir}>{t.sub}</Txt>
        </View>
      </Row>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: "center", maxWidth: 320, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.lineSoft }}>
            <Txt size={12} color={colors.muted} center>{t.disclaimer}</Txt>
          </View>
          <View style={{ alignSelf: "flex-start", maxWidth: "85%", padding: 12, borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: colors.card, boxShadow: shadow.card }}>
            <Txt style={dir}>{t.greeting}</Txt>
          </View>
          {!bubbles.length ? (
            <View style={{ gap: 8 }}>
              {t.suggestions.map((s) => (
                <Pressable key={s} accessibilityRole="button" onPress={() => send(s)} style={{ alignSelf: "flex-start", paddingHorizontal: 14, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, justifyContent: "center" }}>
                  <Txt size={14} w={600}>{s}</Txt>
                </Pressable>
              ))}
            </View>
          ) : null}

          {bubbles.map((b, i) =>
            b.kind === "user" ? (
              <View key={i} style={{ alignSelf: "flex-end", maxWidth: "80%", padding: 6, borderRadius: 18, borderBottomRightRadius: 6, backgroundColor: colors.navy, gap: 6 }}>
                {b.image ? <Image source={{ uri: b.image }} style={{ width: 240, height: 150, borderRadius: 14 }} contentFit="cover" accessibilityLabel={t.sentPhoto} /> : null}
                {b.text ? <Txt color="#FFFFFF" style={[{ paddingHorizontal: 8, paddingVertical: 4 }, dir]}>{b.text}</Txt> : null}
              </View>
            ) : b.kind === "error" ? (
              <View key={i} style={{ alignSelf: "flex-start", maxWidth: "85%", padding: 12, borderRadius: 18, backgroundColor: colors.dangerBg }}>
                <Txt size={14} color={colors.danger}>{b.text}</Txt>
              </View>
            ) : (
              <View key={i} style={{ alignSelf: "flex-start", maxWidth: "88%", padding: 12, borderRadius: 18, borderBottomLeftRadius: 6, backgroundColor: colors.card, boxShadow: shadow.card, gap: 10 }}>
                <Txt style={dir}>{b.text}</Txt>
                {(b.result?.services ?? []).slice(0, 3).map((s) => {
                  const known = catalog?.services.some((x) => x.id === s.id);
                  return (
                    <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={t.selectService(s.name)} disabled={!known} onPress={() => router.push({ pathname: "/hizmet/[id]", params: { id: s.id } })}
                      style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line }}>
                      <View style={{ flex: 1 }}>
                        <Txt size={14} w={700}>{s.name}</Txt>
                        <Txt size={12} color={colors.muted}>{s.startingPriceMinor ? t.fromPrice(money(s.startingPriceMinor)) : t.soon}</Txt>
                      </View>
                      {known ? <View style={{ height: 34, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.cta, justifyContent: "center" }}><Txt size={14} w={700} color="#FFFFFF">{t.select}</Txt></View> : null}
                    </Pressable>
                  );
                })}
                {b.result?.action ? <ActionButton action={b.result.action} onPress={(a) => router.push(a.type === "provider_application" ? "/usta-ol" : a.type === "orders" ? "/siparisler" : "/kesfet")} /> : null}
              </View>
            ),
          )}
          {busy ? <View accessibilityRole="progressbar" accessibilityLabel={t.thinking} style={{ alignSelf: "flex-start", padding: 10 }}><FuwiDot state="thinking" size={30} /></View> : null}
        </ScrollView>

        <View style={{ padding: 12, paddingHorizontal: 16, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.lineSoft, gap: 8 }}>
          {voice.listening ? <Row gap={10}><FuwiDot state="listening" size={22} /><Txt size={13} w={600} color={colors.orangeText} style={[{ flexShrink: 1 }, dir]}>{text ? `“${text}”` : t.listening}</Txt></Row> : null}
          {voice.error ? <Txt size={12} color={colors.muted}>{voice.error}</Txt> : null}
          {image ? (
            <Row gap={8}>
              <Image source={{ uri: image.uri }} style={{ width: 52, height: 52, borderRadius: 10 }} contentFit="cover" />
              <Pressable accessibilityRole="button" accessibilityLabel={t.removePhoto} onPress={() => setImage(null)}><Txt size={13} w={700} color={colors.danger}>{t.remove}</Txt></Pressable>
            </Row>
          ) : null}
          <Row gap={8}>
            <Pressable accessibilityRole="button" accessibilityLabel={t.takePhoto} onPress={() => pick(true)} onLongPress={() => pick(false)} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}>
              <Icon name="camera" size={20} color={colors.navy} />
            </Pressable>
            <VoiceButton voice={voice} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={voice.listening ? home.listening : voice.transcribing ? home.transcribing : t.placeholder}
              placeholderTextColor={colors.muted}
              accessibilityLabel={t.write}
              returnKeyType="send"
              onSubmitEditing={() => send()}
              maxLength={1000}
              style={[{ flex: 1, minWidth: 0, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg, paddingHorizontal: 16, fontFamily: fonts[400], fontSize: 15, color: colors.navy }, dir]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={home.send} disabled={busy || (!text.trim() && !image)} onPress={() => send()} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center", opacity: busy || (!text.trim() && !image) ? 0.5 : 1 }}>
              <Icon name="send" size={19} color="#FFFFFF" />
            </Pressable>
          </Row>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ActionButton({ action, onPress }: { action: FuwiAction; onPress: (a: FuwiAction) => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => onPress(action)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 46, borderRadius: 14, backgroundColor: colors.navy }}>
      <Txt size={15} w={700} color="#FFFFFF">{action.label}</Txt>
      <Icon name="arrow-right" size={17} color="#FFFFFF" />
    </Pressable>
  );
}
