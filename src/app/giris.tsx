import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Logo } from "@/components/brand";
import { Button, Chip, IconButton, Message, Notice, Row, Txt } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { colors, fonts } from "@/theme";

// Web ile aynı giriş yolları: telefona SMS kodu ya da e-postaya kod.
const normalizePhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `+9${digits}`;
  if (digits.length === 10 && digits.startsWith("5")) return `+90${digits}`;
  return null;
};

const inputStyle = { height: 54, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 16, fontFamily: fonts[500], fontSize: 17, color: colors.navy } as const;

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!supabase) return <SafeAreaView style={{ flex: 1 }}><Message title="Demo modu" text="Giriş için uygulamaya Supabase bağlantısı eklenmeli (.env)." action="Kapat" onAction={() => router.back()} /></SafeAreaView>;
  const db = supabase;

  const send = async () => {
    setError("");
    const target = mode === "phone" ? normalizePhone(value) : value.trim().toLowerCase();
    if (!target || (mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target))) {
      setError(mode === "phone" ? "Telefon numaranı 5XX XXX XX XX biçiminde yaz." : "E-posta adresini kontrol et.");
      return;
    }
    setBusy(true);
    const { error: e } = mode === "phone"
      ? await db.auth.signInWithOtp({ phone: target })
      : await db.auth.signInWithOtp({ email: target, options: { shouldCreateUser: true } });
    setBusy(false);
    if (e) { setError(e.status === 429 ? "Çok fazla deneme. Biraz sonra tekrar dene." : "Kod gönderilemedi. Tekrar dene."); return; }
    setSentTo(target);
  };

  const verify = async () => {
    if (!sentTo || code.trim().length < 6) return;
    setBusy(true); setError("");
    const { error: e } = mode === "phone"
      ? await db.auth.verifyOtp({ phone: sentTo, token: code.trim(), type: "sms" })
      : await db.auth.verifyOtp({ email: sentTo, token: code.trim(), type: "email" });
    setBusy(false);
    if (e) { setError("Kod doğrulanamadı. Kodu kontrol et ya da yenisini iste."); return; }
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Row style={{ justifyContent: "space-between" }}>
            <Logo />
            <IconButton name="x" label="Kapat" onPress={() => router.back()} />
          </Row>
          <View style={{ gap: 6, marginTop: 8 }}>
            <Txt size={26} w={800} style={{ letterSpacing: -0.5 }}>{sentTo ? "Kodu gir" : "Giriş yap"}</Txt>
            <Txt color={colors.muted}>{sentTo ? `${sentTo} adresine gelen 6 haneli kodu yaz.` : "Şifre yok: sana tek kullanımlık kod gönderiyoruz."}</Txt>
          </View>

          {!sentTo ? (
            <>
              <Row gap={8}>
                <Chip label="Telefon" icon="smartphone" selected={mode === "phone"} onPress={() => { setMode("phone"); setValue(""); setError(""); }} />
                <Chip label="E-posta" icon="mail" selected={mode === "email"} onPress={() => { setMode("email"); setValue(""); setError(""); }} />
              </Row>
              <TextInput
                value={value}
                onChangeText={setValue}
                keyboardType={mode === "phone" ? "phone-pad" : "email-address"}
                autoCapitalize="none"
                autoComplete={mode === "phone" ? "tel" : "email"}
                textContentType={mode === "phone" ? "telephoneNumber" : "emailAddress"}
                placeholder={mode === "phone" ? "5XX XXX XX XX" : "ornek@eposta.com"}
                placeholderTextColor={colors.muted}
                accessibilityLabel={mode === "phone" ? "Telefon numarası" : "E-posta adresi"}
                style={inputStyle}
              />
              <Button label="Kod gönder" onPress={send} loading={busy} disabled={!value.trim()} />
            </>
          ) : (
            <>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 8))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                placeholder="••••••"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Doğrulama kodu"
                style={[inputStyle, { textAlign: "center", letterSpacing: 8, fontSize: 24, fontFamily: fonts[800] }]}
                autoFocus
              />
              <Button label="Giriş yap" onPress={verify} loading={busy} disabled={code.length < 6} />
              <Button label="Numarayı / adresi değiştir" variant="ghost" size="md" onPress={() => { setSentTo(null); setCode(""); }} />
            </>
          )}

          {error ? <Notice tone="error">{error}</Notice> : null}
          <Txt size={12} color={colors.muted} center>{"Devam ederek Kullanım Şartları'nı ve KVKK Aydınlatma Metni'ni kabul etmiş olursun."}</Txt>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
