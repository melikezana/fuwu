import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Header, Icon, IconButton, Loading, Message, Notice, Row, Txt } from "@/components/ui";
import { errorText } from "@/lib/api";
import { clock } from "@/lib/format";
import { listMessages, sendMessage, startCall, useDemoChat, type Chat } from "@/lib/contact";
import { ReportSheet } from "@/components/ReportSheet";
import { useLang } from "@/lib/lang";
import { detectLang, translateLabel, translateMessage } from "@/lib/translate";
import { useCatalog } from "@/store/catalog";
import { useDemoOrders } from "@/store/demoOrders";
import { colors, fonts, shadow } from "@/theme";

// Sipariş içi mesajlaşma (Martı TAG / Uber kalıbı): iki taraf da gerçek numarasını paylaşmadan yazışır.
export default function ChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const demo = Boolean(useCatalog((s) => s.catalog?.demo));
  const demoTick = useDemoChat((s) => s.byOrder[id]?.length ?? 0);
  const demoOrder = useDemoOrders((s) => s.orders.find((o) => o.id === id));
  const [chat, setChat] = useState<Chat | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [calling, setCalling] = useState(false);
  const [reporting, setReporting] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  // Karşı tarafın farklı dilde yazdığı mesaj, Fuwi ile senin diline çevrilebilir.
  const { lang } = useLang();
  const [translated, setTranslated] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState<string | null>(null);
  const translate = async (messageId: string) => {
    if (translating) return;
    setTranslating(messageId);
    try { const text = await translateMessage(id, messageId, lang); setTranslated((t) => ({ ...t, [messageId]: text })); }
    catch (e) { setError(errorText(e)); } finally { setTranslating(null); }
  };

  const load = useCallback(async () => {
    try { setChat(await listMessages(id)); setError(""); } catch (e) { setError(errorText(e)); }
  }, [id]);

  // Açılışta ve demo cevabı geldikçe yükle; canlıda 5 saniyede bir yenile (ekran açıkken).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, demoTick]);
  useEffect(() => {
    if (demo) return;
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [demo, load]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try { await sendMessage(id, body); setText(""); await load(); } catch (e) { setError(errorText(e)); } finally { setSending(false); }
  };

  const call = async () => {
    setCalling(true);
    try { Alert.alert("FUWU numarasıyla arama", await startCall(id)); } catch (e) { Alert.alert("Arama başlatılamadı", errorText(e)); } finally { setCalling(false); }
  };

  const other = chat?.side === "provider" ? "Müşteri" : name || demoOrder?.provider_name || "Ustan";
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/siparis/${id}`));

  if (!chat) return <SafeAreaView style={{ flex: 1 }}><Header title="Mesajlar" onBack={back} />{error ? <Message icon="wifi-off" title="Mesajlar yüklenemedi" text={error} action="Tekrar dene" onAction={load} /> : <Loading />}</SafeAreaView>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <Header title={other} onBack={back} right={<Row gap={6}>{chat.open ? <IconButton name="phone" label="FUWU numarasıyla ara" round onPress={calling ? undefined : call} /> : null}<IconButton name="flag" label="Şikâyet et" round onPress={() => setReporting(true)} /></Row>} />
      <ReportSheet orderId={id} visible={reporting} onClose={() => setReporting(false)} otherName={other} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scroller} contentContainerStyle={{ padding: 16, gap: 8, flexGrow: 1 }} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}>
          <View style={{ alignSelf: "center", maxWidth: 320, padding: 12, borderRadius: 14, backgroundColor: colors.lineSoft, gap: 4, marginBottom: 8 }}>
            <Row gap={6} style={{ justifyContent: "center" }}><Icon name="shield" size={14} color={colors.navy2} /><Txt size={12} w={700} color={colors.navy2}>Numaran gizli</Txt></Row>
            <Txt size={12} color={colors.muted} style={{ textAlign: "center" }}>Yazışma ve aramalar FUWU üzerinden yapılır. Telefon numarası, e-posta ve IBAN mesajlarda otomatik gizlenir; ödemeyi uygulama dışında yapma.</Txt>
          </View>
          {chat.messages.length === 0 ? <Txt size={14} color={colors.muted} style={{ textAlign: "center", marginTop: 24 }}>{`${other} ile ilk mesajı sen yaz. Örneğin bina girişini ya da park yerini anlatabilirsin.`}</Txt> : null}
          {chat.messages.map((m) => {
            const mine = m.side === chat.side;
            return (
              <View key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", gap: 3 }}>
                <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderBottomRightRadius: mine ? 6 : 18, borderBottomLeftRadius: mine ? 18 : 6, backgroundColor: mine ? colors.navy : colors.card, boxShadow: mine ? undefined : shadow.card }}>
                  <Txt size={15} color={mine ? "#FFFFFF" : colors.navy}>{m.body}</Txt>
                  {translated[m.id] ? <Txt size={14} color={colors.muted} style={{ marginTop: 6, fontStyle: "italic" }}>{translated[m.id]}</Txt> : null}
                </View>
                {!mine && !translated[m.id] && detectLang(m.body) && detectLang(m.body) !== lang ? (
                  <Pressable accessibilityRole="button" accessibilityState={{ busy: translating === m.id }} onPress={() => void translate(m.id)} hitSlop={8} style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
                    <Txt size={12} w={700} color={colors.navy2}>{translating === m.id ? "…" : translateLabel[lang]}</Txt>
                  </Pressable>
                ) : null}
                <Row gap={4} style={{ alignSelf: mine ? "flex-end" : "flex-start" }}>
                  <Txt size={11} color={colors.muted}>{clock(m.created_at)}</Txt>
                  {mine ? <Icon name={m.read ? "check-circle" : "check"} size={12} color={m.read ? colors.green : colors.muted} /> : null}
                </Row>
                {m.redacted ? <Txt size={11} color={colors.muted}>İletişim bilgisi gizlendi.</Txt> : null}
              </View>
            );
          })}
        </ScrollView>
        {error ? <View style={{ paddingHorizontal: 16 }}><Notice tone="error">{error}</Notice></View> : null}
        {chat.open ? (
          <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingTop: 8 }} accessibilityLabel="Hazır yanıtlar">
            {(chat.side === "provider" ? ["Yola çıktım, birazdan oradayım.", "Kapıdayım.", "İş bitti, kontrol edebilir misiniz?"] : ["Kapıyı açıyorum.", "Apartman girişindeyim.", "Biraz gecikebilirim.", "Zile basmanız yeterli."]).map((reply) => (
              <Pressable key={reply} accessibilityRole="button" onPress={() => setText(reply)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card }}>
                <Txt size={13} color={colors.navy}>{reply}</Txt>
              </Pressable>
            ))}
          </ScrollView>
          <Row gap={8} style={{ padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.card, alignItems: "flex-end" }}>
            <TextInput value={text} onChangeText={setText} placeholder="Mesaj yaz" placeholderTextColor={colors.muted} multiline maxLength={1000} accessibilityLabel="Mesaj"
              style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontFamily: fonts[400], fontSize: 15, color: colors.navy }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Gönder" disabled={!text.trim() || sending} onPress={send}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: text.trim() ? colors.cta : colors.lineSoft }}>
              <Icon name="send" size={18} color={text.trim() ? "#FFFFFF" : colors.muted} />
            </Pressable>
          </Row>
          </View>
        ) : (
          <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: colors.line }}><Txt size={13} color={colors.muted} style={{ textAlign: "center" }}>Bu sipariş için mesajlaşma kapandı (iş bittikten 24 saat sonra).</Txt></View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
