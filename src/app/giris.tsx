import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Icon, IconButton, Message, Notice, Row, Txt } from "@/components/ui";
import { API_URL } from "@/lib/config";
import { readPref, writePref } from "@/lib/prefs";
import { authErrorText, smsSignInReady, cleanFullName, completeProfile, displayPhone, fetchProfileState, formatTrMobileInput, normalizeTrMobile } from "@/lib/profile";
import { supabase } from "@/lib/supabase";
import { colors, fonts, shadow } from "@/theme";

/**
 * Martı TAG mantığı: numara → SMS kodu → (yeni hesapsa) ad soyad → başla. Şifre yok, kayıt/giriş ayrımı yok.
 * ?first=1 karşılama ekranından gelir ("Şimdilik göz at" görünür), ?link=1 girişli hesaba telefon bağlar,
 * ?step=name yalnızca ad adımını açar, ?next=/rota başarıdan sonra gidilecek ekran.
 */
type Step = "phone" | "email" | "code" | "name";
const CODE_LENGTH = 6;
const RESEND_SECONDS = 60;

const link = { fontFamily: fonts[700], color: colors.navy, textDecorationLine: "underline" } as const;
const haptic = (type: Haptics.NotificationFeedbackType) => { if (Platform.OS !== "web") Haptics.notificationAsync(type).catch(() => {}); };

function CodeBoxes({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const input = useRef<TextInputInstance>(null);
  return (
    <Pressable accessibilityRole="none" onPress={() => input.current?.focus()} style={{ alignSelf: "stretch" }}>
      <Row gap={8} style={{ justifyContent: "space-between" }}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const active = !disabled && (i === value.length || (i === CODE_LENGTH - 1 && value.length === CODE_LENGTH));
          return (
            <View key={i} style={{ flex: 1, maxWidth: 56, height: 62, borderRadius: 16, borderWidth: active ? 2 : 1, borderColor: active ? colors.orange : colors.line, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", boxShadow: shadow.card }}>
              <Txt size={26} w={800}>{value[i] ?? ""}</Txt>
            </View>
          );
        })}
      </Row>
      {/* Görünmez gerçek alan: SMS kodu otomatik önerisi (iOS) / SMS okuma (Android) ve yapıştırma bununla çalışır. */}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, "").slice(0, CODE_LENGTH))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        autoFocus
        editable={!disabled}
        accessibilityLabel="6 haneli doğrulama kodu"
        caretHidden
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, color: "transparent", fontSize: 1 }}
      />
    </Pressable>
  );
}

function Check({ checked, label, onPress }: { checked: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} hitSlop={4}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 44, paddingVertical: 6 }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: checked ? 0 : 1.5, borderColor: colors.line, backgroundColor: checked ? colors.cta : colors.card, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
        {checked ? <Icon name="check" size={16} color="#FFFFFF" /> : null}
      </View>
      <Txt size={15} style={{ flex: 1, lineHeight: 21 }}>{label}</Txt>
    </Pressable>
  );
}

export default function Login() {
  const router = useRouter();
  const params = useLocalSearchParams<{ first?: string; link?: string; step?: string; next?: string; code?: string; error?: string }>();
  const linking = params.link === "1";
  const first = params.first === "1";
  const [step, setStep] = useState<Step>(params.step === "name" ? "name" : "phone");
  const [via, setVia] = useState<"phone" | "email">("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [smsDown, setSmsDown] = useState(false);
  // SMS sağlayıcısı bağlı değilken telefon kodu hiç gitmez: ekran doğrudan e-postayla açılır.
  const [smsReady, setSmsReady] = useState(true);
  useEffect(() => {
    if (linking) return;
    let alive = true;
    void smsSignInReady().then((ready) => {
      if (!alive || ready) return;
      setSmsReady(false);
      setStep((current) => (current === "phone" ? "email" : current));
      setVia((current) => (current === "phone" ? "email" : current));
    });
    return () => { alive = false; };
  }, [linking]);
  const [name, setName] = useState("");
  const [marketing, setMarketingChoice] = useState(false);
  const [pro, setPro] = useState(() => readPref<string>("role", "") === "pro");
  const verifying = useRef(false);
  // E-postadaki bağlantı (fuwu://giris?code=…) uygulamayı açınca oturum bu telefonda kurulur (PKCE).
  const fromLink = useRef(false);
  const linkCode = typeof params.code === "string" ? params.code : "";
  const linkError = typeof params.error === "string" ? params.error : "";
  useEffect(() => {
    const client = supabase;
    if (!client || fromLink.current || (!linkCode && !linkError)) return;
    fromLink.current = true;
    const fail = (text: string) => { setBusy(false); setVia("email"); setStep("email"); setError(text); haptic(Haptics.NotificationFeedbackType.Error); };
    void (async () => {
      if (!linkCode) { fail("Bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bir kod iste."); return; }
      setBusy(true); setError("");
      const { error: e } = await client.auth.exchangeCodeForSession(linkCode);
      if (e) { fail("Bağlantı bu telefonda açılamadı. Kodu bu telefondan iste; e-postadaki 6 haneli kodu yaz ya da bağlantıya bu telefondan dokun."); return; }
      haptic(Haptics.NotificationFeedbackType.Success);
      const state = await fetchProfileState();
      setBusy(false);
      if (state?.needs_name) { setStep("name"); return; }
      writePref("onboarded", true);
      const next = params.next && params.next.startsWith("/") && !params.next.startsWith("//") ? (params.next as Href) : "/";
      router.replace(next);
    })();
    // Yalnızca bağlantı değiştiğinde çalışır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkCode, linkError]);

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  useEffect(() => {
    if (step !== "code" || wait <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step, wait]);

  if (!supabase) {
    return <SafeAreaView style={{ flex: 1 }}><Message title="Demo modu" text="Giriş için uygulamaya Supabase bağlantısı eklenmeli (.env)." action="Kapat" onAction={() => (router.canGoBack() ? router.back() : router.replace("/"))} /></SafeAreaView>;
  }
  const db = supabase;
  const normalized = normalizeTrMobile(phone);
  const openDoc = (path: string) => WebBrowser.openBrowserAsync(`${API_URL}${path}`);

  const leave = (asPro = false) => {
    writePref("onboarded", true);
    if (asPro) { writePref("role", "pro"); router.replace("/usta-ol"); return; }
    // Bağlantıyla açılan giriş ekranı üstteki eski giriş ekranına geri dönmesin.
    if (fromLink.current) { router.replace(params.next && params.next.startsWith("/") && !params.next.startsWith("//") ? (params.next as Href) : "/"); return; }
    if (params.next && params.next.startsWith("/") && !params.next.startsWith("//")) { router.replace(params.next as Href); return; }
    if (router.canGoBack()) router.back(); else router.replace("/");
  };

  const send = async (resend = false) => {
    if (busy) return;
    setError("");
    const target = via === "phone" ? normalized : email.trim().toLowerCase();
    if (!target || (via === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target))) {
      setError(via === "phone" ? "Cep numaranı 5XX XXX XX XX biçiminde yaz." : "E-posta adresini kontrol et.");
      return;
    }
    setBusy(true);
    const { error: e } = via === "email"
      ? await db.auth.signInWithOtp({ email: target, options: { shouldCreateUser: true, emailRedirectTo: `${API_URL}/uygulama-giris` } })
      : linking
        ? await db.auth.updateUser({ phone: target })
        : await db.auth.signInWithOtp({ phone: target, options: { shouldCreateUser: true } });
    setBusy(false);
    if (e) {
      const info = authErrorText(e, linking ? "link" : "send");
      setError(info.text);
      if (info.smsDown && via === "phone") setSmsDown(true);
      haptic(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setSentTo(target);
    setCode("");
    setNow(Date.now());
    setResendAt(Date.now() + RESEND_SECONDS * 1000);
    if (!resend) setStep("code");
  };

  const verify = async (token: string) => {
    if (verifying.current || token.length < CODE_LENGTH) return; // e-posta 6–8, telefon 6 hane
    verifying.current = true;
    setBusy(true); setError("");
    const { error: e } = via === "email"
      ? await db.auth.verifyOtp({ email: sentTo, token, type: "email" })
      : await db.auth.verifyOtp({ phone: sentTo, token, type: linking ? "phone_change" : "sms" });
    if (e) {
      verifying.current = false;
      setBusy(false);
      setCode("");
      setError(authErrorText(e, "verify").text);
      haptic(Haptics.NotificationFeedbackType.Error);
      return;
    }
    haptic(Haptics.NotificationFeedbackType.Success);
    if (linking) {
      setBusy(false);
      Alert.alert("Telefonun doğrulandı", "Artık numaranla da şifresiz giriş yapabilirsin.");
      leave();
      return;
    }
    const state = await fetchProfileState();
    setBusy(false);
    verifying.current = false;
    if (state?.needs_name) { setStep("name"); return; }
    leave(pro && first);
  };

  const saveName = async () => {
    const cleaned = cleanFullName(name);
    if (!cleaned.ok) { setError(cleaned.error); return; }
    setBusy(true); setError("");
    const failure = await completeProfile(cleaned.name, marketing);
    setBusy(false);
    if (failure) { setError(failure); haptic(Haptics.NotificationFeedbackType.Error); return; }
    haptic(Haptics.NotificationFeedbackType.Success);
    leave(pro);
  };

  const onCode = (value: string) => {
    setCode(value);
    if (error) setError("");
    if (value.length === CODE_LENGTH) void verify(value);
  };

  const back = () => {
    setError("");
    if (step === "code") { setStep(via === "email" ? "email" : "phone"); setCode(""); return; }
    if (step === "email" && smsReady) { setStep("phone"); setVia("phone"); return; }
    if (router.canGoBack()) router.back(); else router.replace("/");
  };

  const title = step === "phone" ? (linking ? "Telefonunu doğrula" : "Telefon numaranı gir")
    : step === "email" ? "E-posta adresin"
    : step === "code" ? "Kodu gir"
    : "Sana nasıl hitap edelim?";
  const subtitle = step === "phone" ? (linking ? "Doğrulanan numarayla uygulamaya şifresiz girersin." : "Hesabın numaranla açılır. Şifre yok; her girişte 6 haneli bir kod göndeririz.")
    : step === "email" ? "Adresine bir giriş kodu ve bağlantısı göndereceğiz. Şifre yok."
    : step === "code" ? (via === "phone" ? `${displayPhone(sentTo)} numarasına gönderdik. Kod birkaç saniye içinde gelir.` : `${sentTo} adresine gönderdik. Koddaki rakamları yaz ya da e-postadaki bağlantıya bu telefondan dokun. Gelmediyse gereksiz (spam) klasörüne bak.`)
    : "Usta randevuda seni bu adla karşılar.";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Row style={{ justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 6, minHeight: 52 }}>
          {step === "name" ? <View /> : <IconButton name={step === "phone" || (step === "email" && !smsReady) ? "x" : "chevron-left"} label={step === "phone" || (step === "email" && !smsReady) ? "Kapat" : "Geri"} onPress={back} />}
          {first && (step === "phone" || (step === "email" && !smsReady)) ? (
            <Pressable accessibilityRole="button" onPress={() => leave()} hitSlop={10} style={{ paddingVertical: 8, paddingHorizontal: 4 }}>
              <Txt size={15} w={600} color={colors.muted}>Şimdilik göz at</Txt>
            </Pressable>
          ) : null}
        </Row>

        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, gap: 22 }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 8 }}>
            <Txt size={30} w={800} style={{ letterSpacing: -0.9, lineHeight: 35 }}>{title}</Txt>
            <Txt size={16} color={colors.muted} style={{ lineHeight: 23 }}>{subtitle}</Txt>
            {step === "code" ? (
              <Pressable accessibilityRole="button" onPress={back} hitSlop={8} style={{ alignSelf: "flex-start", paddingVertical: 4 }}>
                <Txt size={15} w={700} color={colors.orangeText}>{via === "phone" ? "Numarayı değiştir" : "Adresi değiştir"}</Txt>
              </Pressable>
            ) : null}
          </View>

          {step === "phone" ? (
            <Row gap={0} style={{ height: 66, borderRadius: 18, borderWidth: 1.5, borderColor: error ? colors.danger : colors.line, backgroundColor: colors.card, boxShadow: shadow.card, overflow: "hidden" }}>
              <View style={{ height: "100%", flexShrink: 0, paddingHorizontal: 16, justifyContent: "center", borderRightWidth: 1, borderRightColor: colors.lineSoft }}>
                <Txt size={19} w={700}>🇹🇷 +90</Txt>
              </View>
              <TextInput
                value={phone}
                onChangeText={(t) => { setPhone(formatTrMobileInput(t)); if (error) setError(""); }}
                onSubmitEditing={() => void send()}
                keyboardType="phone-pad"
                autoComplete="tel"
                textContentType="telephoneNumber"
                placeholder="5XX XXX XX XX"
                placeholderTextColor="#A3A8B4"
                returnKeyType="next"
                autoFocus
                maxLength={13}
                accessibilityLabel="Cep telefonu numarası"
                style={{ flex: 1, minWidth: 0, height: "100%", paddingHorizontal: 16, fontFamily: fonts[600], fontSize: 22, letterSpacing: 0.5, color: colors.navy }}
              />
            </Row>
          ) : null}

          {step === "email" ? (
            <TextInput
              value={email}
              onChangeText={(t) => { setEmail(t); if (error) setError(""); }}
              onSubmitEditing={() => void send()}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              placeholder="ornek@eposta.com"
              placeholderTextColor="#A3A8B4"
              autoFocus
              accessibilityLabel="E-posta adresi"
              style={{ height: 62, borderRadius: 18, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 18, fontFamily: fonts[500], fontSize: 18, color: colors.navy }}
            />
          ) : null}

          {step === "code" ? (
            <View style={{ gap: 18 }}>
              {via === "phone" ? <CodeBoxes value={code} onChange={onCode} disabled={busy} /> : (
                // E-posta kodunun uzunluğu Supabase ayarına göre 6–8 hane olabilir: elle onaylanır.
                <TextInput
                  value={code}
                  onChangeText={(t) => { setCode(t.replace(/\D/g, "").slice(0, 8)); if (error) setError(""); }}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  placeholder="••••••"
                  placeholderTextColor="#A3A8B4"
                  autoFocus
                  accessibilityLabel="E-postana gelen kod"
                  style={{ height: 62, borderRadius: 18, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.card, textAlign: "center", letterSpacing: 8, fontFamily: fonts[800], fontSize: 24, color: colors.navy }}
                />
              )}
              <Row style={{ justifyContent: "space-between" }}>
                {busy ? <Txt size={14} color={colors.muted}>Doğrulanıyor…</Txt> : <View />}
                <Pressable accessibilityRole="button" disabled={wait > 0 || busy} onPress={() => void send(true)} hitSlop={8} style={{ paddingVertical: 6 }}>
                  <Txt size={15} w={700} color={wait > 0 ? colors.muted : colors.orangeText}>
                    {wait > 0 ? `Kodu tekrar gönder · 0:${String(wait).padStart(2, "0")}` : "Kodu tekrar gönder"}
                  </Txt>
                </Pressable>
              </Row>
            </View>
          ) : null}

          {step === "name" ? (
            <View style={{ gap: 14 }}>
              <TextInput
                value={name}
                onChangeText={(t) => { setName(t); if (error) setError(""); }}
                onSubmitEditing={() => void saveName()}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                placeholder="Ad soyad"
                placeholderTextColor="#A3A8B4"
                autoFocus
                maxLength={80}
                returnKeyType="done"
                accessibilityLabel="Adın ve soyadın"
                style={{ height: 62, borderRadius: 18, borderWidth: 1.5, borderColor: error ? colors.danger : colors.line, backgroundColor: colors.card, paddingHorizontal: 18, fontFamily: fonts[600], fontSize: 19, color: colors.navy }}
              />
              <Check checked={pro} onPress={() => setPro(!pro)} label="Ustayım, FUWU'dan iş almak istiyorum" />
              <Check checked={marketing} onPress={() => setMarketingChoice(!marketing)} label="Kampanya ve fırsatlardan SMS ve e-postayla haberdar olmak istiyorum. İstediğim an kapatabilirim." />
            </View>
          ) : null}

          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={{ flex: 1 }} />

          <View style={{ gap: 12 }}>
            {step === "phone" || step === "email" ? (
              <Button label={linking ? "Kod gönder" : "Devam"} iconRight="arrow-right" onPress={() => void send()} loading={busy}
                disabled={step === "phone" ? !normalized : !email.trim()} />
            ) : null}
            {step === "code" && via === "email" ? <Button label="Giriş yap" onPress={() => void verify(code)} loading={busy} disabled={code.length < 6} /> : null}
            {step === "name" ? <Button label="Başla" iconRight="arrow-right" onPress={() => void saveName()} loading={busy} disabled={name.trim().length < 2} /> : null}
            {step === "phone" && !linking ? (
              <Pressable accessibilityRole="button" onPress={() => { setVia("email"); setStep("email"); setError(""); }} hitSlop={6}
                style={{ alignSelf: "center", paddingVertical: 10, paddingHorizontal: 12 }}>
                <Txt size={15} w={smsDown ? 800 : 600} color={smsDown ? colors.orangeText : colors.navy}>E-posta ile devam et</Txt>
              </Pressable>
            ) : null}
            {step === "phone" || step === "name" || (step === "email" && !smsReady) ? (
              <Txt size={12} color={colors.muted} center style={{ lineHeight: 18 }}>
                {"Devam ederek "}
                <Text accessibilityRole="link" style={link} onPress={() => void openDoc("/kullanim-sartlari")}>Kullanım Şartları</Text>
                {"'nı kabul etmiş ve "}
                <Text accessibilityRole="link" style={link} onPress={() => void openDoc("/kvkk")}>KVKK Aydınlatma Metni</Text>
                {"'ni okumuş olursun."}
              </Txt>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
