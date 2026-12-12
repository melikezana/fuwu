import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomBar, Button, Header, Icon, Row, Sparkle, Txt } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { supabase } from "@/lib/supabase";
import { openWebSignedIn } from "@/lib/web";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors, fonts, shadow } from "@/theme";

/**
 * Usta başvurusu, tek sohbette: giriş → meslek, ilçe, ad, telefon → onay → belgeler → Face ID.
 * Fuwi her adımda tek soru sorar; cevaplar sohbette kalır. Sitedeki başvuruyla aynı servisler ve doğrulama.
 */
const NOTICE_VERSION = "aydinlatma-usta-2026-11-13";
type DocStatus = "missing" | "uploaded" | "in_review" | "approved" | "rejected" | "expired";
type Doc = { code: string; label: string; required: boolean; status: DocStatus };
type Onboarding = { signedIn: true; application: { id: string; status: string } | null; approved: boolean; faceDevices: number; documents: Doc[] };
type Line = { from: "fuwi" | "user"; text: string };
type Step = "loading" | "login" | "error" | "category" | "district" | "name" | "phone" | "consent" | "docs" | "face" | "done";

const needsUpload = (doc: Doc) => doc.status === "missing" || doc.status === "rejected" || doc.status === "expired";
const statusText: Record<DocStatus, string> = { missing: "Eksik", uploaded: "Yüklendi", in_review: "İnceleniyor", approved: "Onaylandı", rejected: "Yeniden yükle", expired: "Süresi doldu" };

export default function ProviderApply() {
  const router = useRouter();
  const catalog = useCatalog((s) => s.catalog);
  const session = useAuth((s) => s.session);
  const ready = useAuth((s) => s.ready);
  const demo = !supabase;
  const scroll = useRef<ScrollViewInstance>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [step, setStep] = useState<Step>("loading");
  const [state, setState] = useState<Onboarding | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notice, setNotice] = useState(NOTICE_VERSION);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState("");
  const [error, setError] = useState("");

  const categories = catalog?.categories ?? [];
  const districts = catalog?.districts ?? [];
  const say = (...texts: string[]) => setLines((current) => [...current, ...texts.map((text) => ({ from: "fuwi" as const, text }))]);
  const reply = (text: string) => setLines((current) => [...current, { from: "user", text }]);

  const docsStep = (s: Onboarding) => {
    const missing = s.documents.filter((doc) => doc.required && needsUpload(doc));
    if (!missing.length) { faceStep(s); return; }
    say(`Şimdi belgeler: ${missing.map((doc) => doc.label).join(", ")}. Her birinin fotoğrafını çek ya da galeriden seç.`);
    setStep("docs");
  };
  const faceStep = (s: Onboarding) => {
    if (s.faceDevices > 0) { say("Belgelerin ve Face ID'n tamam. Onaydan sonra iş almaya başlarsın."); setStep("done"); return; }
    say(s.approved
      ? "Son adım: Face ID. Bu telefonu usta panelinde bir kez eklersin; işe her başlarken müşterinin yanında yüzünle onaylarsın."
      : "Belgelerin ekibimize ulaştı. Başvurun onaylanınca son adım Face ID olacak; onaylanınca bildirim gelir.");
    setStep(s.approved ? "face" : "done");
  };

  // Oturum ve başvuru durumu: giriş yoksa önce giriş; başvurusu olan ustayı kaldığı adımdan devam ettirir.
  const sessionId = session?.user.id ?? "";
  useEffect(() => {
    if (!demo && !ready) return;
    let alive = true;
    void (async () => {
      if (demo) { setLines([{ from: "fuwi", text: "Başvuru 3 adım: bilgilerin, belgelerin, Face ID." }, { from: "fuwi", text: "Hangi işi yapıyorsun?" }]); setStep("category"); return; }
      if (!sessionId) {
        setLines([{ from: "fuwi", text: "Başvuru 3 adım: bilgilerin, belgelerin, Face ID. Önce giriş yap; hesabın yoksa bir dakikada açılır." }]);
        setStep("login");
        return;
      }
      setStep("loading");
      try {
        const [s, info] = await Promise.all([
          api<Onboarding>("/api/provider-onboarding", { auth: true }),
          api<{ noticeVersion: string }>("/api/provider-application").catch(() => null),
        ]);
        if (!alive) return;
        if (info?.noticeVersion) setNotice(info.noticeVersion);
        setState(s);
        setLines([]);
        if (s.application) { say(s.approved ? "Başvurun onaylandı, hoş geldin!" : "Başvurun elimizde, ekibimiz inceliyor."); docsStep(s); return; }
        const full = (session?.user.user_metadata?.full_name as string | undefined)?.trim() ?? "";
        if (full.includes(" ")) setName(full);
        say("Başvuru 3 adım: bilgilerin, belgelerin, Face ID.", "Hangi işi yapıyorsun?");
        setStep("category");
      } catch (e) {
        if (!alive) return;
        setLines([{ from: "fuwi", text: `Başvuru bilgilerine ulaşılamadı. ${errorText(e)}` }]);
        setStep("error");
      }
    })();
    return () => { alive = false; };
    // Yalnızca oturum değişince yeniden yüklenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sessionId, demo]);

  useEffect(() => { const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); return () => clearTimeout(t); }, [lines.length, step]);

  const pickCategory = (id: string, label: string) => { setCategoryId(id); reply(label); say("Hangi ilçede çalışıyorsun?"); setStep("district"); };
  const pickDistrict = (id: string, label: string) => {
    setDistrictId(id); reply(label);
    if (name) { say(`Adın soyadın ${name} olarak mı kalsın? Değiştirmek istersen yaz.`); setDraft(name); } else say("Adın soyadın?");
    setStep("name");
  };
  const submitText = () => {
    setError("");
    const value = draft.replace(/\s+/g, " ").trim();
    if (step === "name") {
      if (value.length < 5 || !value.includes(" ")) { setError("Adını ve soyadını birlikte yaz."); return; }
      setName(value); reply(value); setDraft(""); say("Cep telefonun?"); setStep("phone");
      return;
    }
    if (step === "phone") {
      const digits = value.replace(/\D/g, "").replace(/^(90|0)/, "");
      if (!/^5\d{9}$/.test(digits)) { setError("Numarayı 05xx xxx xx xx biçiminde yaz."); return; }
      setPhone(digits); reply(`0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8)}`); setDraft("");
      say("Son kontrol: bilgilerin doğruysa aydınlatma metnini onaylayıp gönder.");
      setStep("consent");
    }
  };

  const submitApplication = async () => {
    setError(""); setBusy(true);
    try {
      if (!demo) {
        await api("/api/provider-application", { method: "POST", auth: true, body: { fullName: name, phone: `0${phone}`, categoryId, districtId, experienceYears: "", introduction: "", privacyNoticeVersion: notice } });
        const s = await api<Onboarding>("/api/provider-onboarding", { auth: true });
        setState(s);
        reply("Onaylıyorum, gönder");
        say("Başvurun alındı.");
        docsStep(s);
      } else {
        reply("Onaylıyorum, gönder"); say("Demo: başvuru gönderilmedi."); setStep("done");
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const upload = async (doc: Doc, camera: boolean) => {
    if (!state || uploading) return;
    setError("");
    const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError(camera ? "Kamera izni gerekli. Ayarlardan izin ver." : "Galeri izni gerekli. Ayarlardan izin ver."); return; }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.5, allowsEditing: false };
    const picked = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    const type = asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
    const form = new FormData();
    form.append("documentType", doc.code);
    form.append("document", { uri: asset.uri, name: `${doc.code}.${type === "image/png" ? "png" : "jpg"}`, type } as unknown as Blob);
    setUploading(doc.code);
    try {
      await api<{ ok: boolean; message: string }>("/api/provider-onboarding", { method: "POST", auth: true, form });
      const documents = state.documents.map((item) => (item.code === doc.code ? { ...item, status: "uploaded" as const } : item));
      const next = { ...state, documents };
      setState(next);
      reply(`${doc.label} yüklendi`);
      if (!documents.some((item) => item.required && needsUpload(item))) faceStep(next);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setUploading("");
    }
  };

  const openFace = async () => {
    setBusy(true);
    try { await openWebSignedIn("/provider-dashboard/profile#face-id"); } finally { setBusy(false); }
    // Panelden dönünce cihaz sayısı yenilenir.
    try {
      const s = await api<Onboarding>("/api/provider-onboarding", { auth: true });
      setState(s);
      if (s.faceDevices > 0) { reply("Face ID eklendi"); say("Hepsi tamam! İş geldiğinde bildirim alırsın; işe başlarken Face ID ile onaylarsın."); setStep("done"); }
    } catch { /* bağlantı yoksa düğme yerinde kalır */ }
  };

  const textStep = step === "name" || step === "phone";
  const category = categories.find((c) => c.id === categoryId);
  const district = districts.find((d) => d.id === districtId);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Header title="Usta ol" onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
          {lines.map((line, i) => (line.from === "fuwi" ? <FuwiLine key={i} text={line.text} /> : <UserLine key={i} text={line.text} />))}
          {step === "loading" ? <ActivityIndicator color={colors.navy} style={{ marginTop: 12 }} /> : null}

          {step === "login" ? (
            <View style={{ gap: 10 }}>
              <Button label="Giriş yap" icon="log-in" onPress={() => router.push({ pathname: "/giris", params: { next: "/usta-ol" } })} />
            </View>
          ) : null}
          {step === "error" ? <Button label="Tekrar dene" variant="secondary" onPress={() => router.replace("/usta-ol")} /> : null}

          {step === "category" ? <Chips items={categories.map((c) => ({ id: c.id, label: c.name }))} onPick={pickCategory} /> : null}
          {step === "district" ? <Chips items={districts.map((d) => ({ id: d.id, label: d.name }))} onPick={pickDistrict} /> : null}

          {step === "consent" ? (
            <View style={{ gap: 12, padding: 16, borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card }}>
              {[["İş", category?.name ?? "-"], ["İlçe", district?.name ?? "-"], ["Ad soyad", name], ["Telefon", `0${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6, 8)} ${phone.slice(8)}`]].map(([k, v]) => (
                <Row key={k} style={{ justifyContent: "space-between" }}><Txt size={13} color={colors.muted}>{k}</Txt><Txt w={600}>{v}</Txt></Row>
              ))}
              <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/provider-application`)}>
                <Txt size={14} w={700} style={{ textDecorationLine: "underline" }}>Aydınlatma metnini oku</Txt>
              </Pressable>
              <Button label="Okudum, başvurumu gönder" loading={busy} onPress={() => void submitApplication()} />
            </View>
          ) : null}

          {step === "docs" && state ? (
            <View style={{ gap: 10 }}>
              {state.documents.filter((doc) => doc.required || !needsUpload(doc)).map((doc) => (
                <View key={doc.code} style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card }}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <Txt w={700} style={{ flex: 1 }}>{doc.label}</Txt>
                    <Row gap={6}>
                      {needsUpload(doc) ? null : <Icon name="check-circle" size={15} color={colors.greenDark} />}
                      <Txt size={13} color={needsUpload(doc) ? colors.danger : colors.greenDark}>{statusText[doc.status]}</Txt>
                    </Row>
                  </Row>
                  {needsUpload(doc) ? (
                    uploading === doc.code ? <ActivityIndicator color={colors.navy} /> : (
                      <Row gap={8}>
                        <View style={{ flex: 1 }}><Button label="Fotoğraf çek" icon="camera" size="md" disabled={Boolean(uploading)} onPress={() => void upload(doc, true)} /></View>
                        <View style={{ flex: 1 }}><Button label="Galeriden" icon="image" size="md" variant="secondary" disabled={Boolean(uploading)} onPress={() => void upload(doc, false)} /></View>
                      </Row>
                    )
                  ) : null}
                </View>
              ))}
              <Txt size={12} color={colors.muted}>Belgelerin yalnızca FUWU doğrulama ekibine görünür; yapay zekâya gönderilmez.</Txt>
            </View>
          ) : null}

          {step === "face" ? <Button label="Face ID'yi ekle" icon="smile" loading={busy} onPress={() => void openFace()} /> : null}
          {step === "done" ? (
            <View style={{ gap: 10 }}>
              {state?.approved ? <Button label="Usta Paneli'ni aç" icon="external-link" onPress={() => void openWebSignedIn("/provider-dashboard")} /> : null}
              <Button label="Ana sayfa" variant="secondary" onPress={() => router.replace("/")} />
            </View>
          ) : null}

          {error ? <Txt size={14} color={colors.danger}>{error}</Txt> : null}
        </ScrollView>
        {textStep ? (
          <BottomBar>
            <Row gap={10}>
              <TextInput value={draft} onChangeText={setDraft} placeholder={step === "name" ? "Ad Soyad" : "05xx xxx xx xx"} placeholderTextColor={colors.muted}
                keyboardType={step === "phone" ? "phone-pad" : "default"} autoComplete={step === "phone" ? "tel" : "name"} autoFocus maxLength={step === "phone" ? 16 : 80}
                returnKeyType="send" onSubmitEditing={submitText}
                style={{ flex: 1, height: 52, borderRadius: 26, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 18, fontFamily: fonts[500], fontSize: 17, color: colors.navy }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Gönder" onPress={submitText}
                style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.cta, alignItems: "center", justifyContent: "center" }}>
                <Icon name="arrow-up" size={20} color="#FFFFFF" />
              </Pressable>
            </Row>
          </BottomBar>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FuwiLine({ text }: { text: string }) {
  return (
    <Row gap={10} style={{ alignItems: "flex-start" }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }}><Sparkle size={14} /></View>
      <View style={{ flex: 1, padding: 12, borderRadius: 16, borderTopLeftRadius: 6, backgroundColor: colors.card, boxShadow: shadow.card }}>
        <Txt w={500} style={{ lineHeight: 21 }}>{text}</Txt>
      </View>
    </Row>
  );
}

function UserLine({ text }: { text: string }) {
  return (
    <View style={{ alignSelf: "flex-end", maxWidth: "80%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderTopRightRadius: 6, backgroundColor: colors.navy }}>
      <Txt w={600} color="#FFFFFF">{text}</Txt>
    </View>
  );
}

function Chips({ items, onPick }: { items: { id: string; label: string }[]; onPick: (id: string, label: string) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginLeft: 42 }}>
      {items.map((item) => (
        <Pressable key={item.id} accessibilityRole="button" onPress={() => onPick(item.id, item.label)}
          style={({ pressed }) => ({ paddingHorizontal: 16, minHeight: 44, justifyContent: "center", borderRadius: 22, backgroundColor: colors.card, boxShadow: shadow.card, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <Txt w={600}>{item.label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}
