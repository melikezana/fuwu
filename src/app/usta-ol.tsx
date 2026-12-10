import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomBar, Button, Header, Icon, Row, Sparkle, Txt, type IconName } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors, fonts, shadow } from "@/theme";

// Usta başvurusu: Fuwi gibi tek tek soran, adım adım akış (sitedeki başvuruyla aynı servis ve doğrulama).
const NOTICE_VERSION = "aydinlatma-usta-2026-11-13";
const experience = [["Yeni başlıyorum", "0"], ["1-3 yıl", "2"], ["3-10 yıl", "5"], ["10 yıldan fazla", "12"]] as const;
const perks: [IconName, string, string][] = [
  ["tag", "Sabit fiyatla sat", "Paketlerini ve fiyatlarını sen belirlersin; pazarlık yok."],
  ["calendar", "Takvimin senin", "Boş saatlerini açarsın, müşteri doğrudan randevu alır."],
  ["shield", "Ödeme güvencede", "Müşteri öder, iş bitince hak edişin hesabına geçer."],
  ["smartphone", "Uygulama numarasıyla iletişim", "Müşterinle FUWU üzerinden yazışır ve konuşursun; numaran gizli kalır."],
];

export default function ProviderApply() {
  const router = useRouter();
  const catalog = useCatalog((s) => s.catalog);
  const session = useAuth((s) => s.session);
  const demo = !supabase;
  const [step, setStep] = useState(0);
  const [categoryId, setCategoryId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [name, setName] = useState(() => (session?.user.user_metadata?.full_name as string | undefined) ?? "");
  const [phone, setPhone] = useState("");
  const [years, setYears] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(NOTICE_VERSION);

  useEffect(() => {
    if (demo) return;
    api<{ noticeVersion: string }>("/api/provider-application").then((r) => r.noticeVersion && setNotice(r.noticeVersion)).catch(() => {});
  }, [demo]);

  const categories = catalog?.categories ?? [];
  const districts = catalog?.districts ?? [];
  const digits = phone.replace(/\D/g, "").replace(/^(90|0)/, "");
  const phoneOk = /^5\d{9}$/.test(digits);
  const questions = ["Hangi hizmeti veriyorsun?", "Hangi ilçede çalışıyorsun?", "Adın soyadın ne?", "Cep telefonun?", "Kaç yıldır bu işi yapıyorsun?", "Son adım: bilgilerini kontrol et"];
  const canNext = [true, Boolean(categoryId), Boolean(districtId), name.trim().length >= 5 && name.trim().includes(" "), phoneOk, true, accepted][step] ?? true;
  const category = categories.find((c) => c.id === categoryId);
  const district = districts.find((d) => d.id === districtId);

  const submit = async () => {
    setError("");
    if (!demo && !session) { router.push("/giris"); return; }
    setBusy(true);
    try {
      if (!demo) {
        await api("/api/provider-application", { method: "POST", auth: true, body: { fullName: name.trim(), phone: `0${digits}`, categoryId, districtId, experienceYears: years, introduction: "", privacyNoticeVersion: notice } });
      }
      setStep(7);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const next = () => (step === 6 ? submit() : setStep((s) => s + 1));

  if (step === 7) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 18, flexGrow: 1, justifyContent: "center" }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center", alignSelf: "center" }}>
            <Icon name="check" size={34} color={colors.greenDark} />
          </View>
          <Txt size={26} w={800} center style={{ letterSpacing: -0.6 }}>Başvurun alındı</Txt>
          <Txt center color={colors.muted}>{demo ? "Demo: gerçek başvuru gönderilmedi." : "Ekibimiz başvurunu inceleyip telefonuna bilgi verecek."}</Txt>
          <View style={{ gap: 12, padding: 16, borderRadius: 20, backgroundColor: colors.card, boxShadow: shadow.card }}>
            <Txt w={700}>Sırada ne var?</Txt>
            {[["file-text", "Usta Paneli'nden kimlik ve mesleki belgelerini yükle."], ["tag", "Hizmet paketlerini ve fiyatlarını ekle."], ["calendar", "Çalışma saatlerini aç."], ["smartphone", "Profil > Face ID'den telefonunu ekle; işe başlarken onay vereceksin."]].map(([icon, text]) => (
              <Row key={text} gap={12}><Icon name={icon as IconName} size={17} color={colors.navy} /><Txt size={14} style={{ flex: 1 }}>{text}</Txt></Row>
            ))}
          </View>
          <Button label="Belgelerini yükle ve Face ID ekle" icon="file-text" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/?fuwi=usta`)} />
          <Button label="Usta Paneli'ni aç" variant="secondary" icon="external-link" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/provider-dashboard`)} />
          <Button label="Ana sayfaya dön" variant="secondary" onPress={() => router.replace("/")} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Header title="Usta ol" onBack={() => (step > 0 ? setStep((s) => s - 1) : router.canGoBack() ? router.back() : router.replace("/"))} />
      {step > 0 ? (
        <View style={{ flexDirection: "row", gap: 4, paddingHorizontal: 20, marginBottom: 8 }} accessibilityLabel={`Adım ${step} / 6`}>
          {[1, 2, 3, 4, 5, 6].map((i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? colors.navy : colors.line }} />)}
        </View>
      ) : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
          {step === 0 ? (
            <>
              <Txt size={30} w={800} style={{ letterSpacing: -1, lineHeight: 34 }}>{"FUWU'da hizmetini sat,\nişini büyüt."}</Txt>
              <Txt color={colors.muted}>Başvuru 2 dakika sürer. Fuwi sana tek tek soracak.</Txt>
              <View style={{ borderRadius: 20, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 16 }}>
                {perks.map(([icon, title, text], i) => (
                  <Row key={title} gap={14} style={{ paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.lineSoft }}>
                    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={17} color={colors.navy} /></View>
                    <View style={{ flex: 1, gap: 2 }}><Txt w={700}>{title}</Txt><Txt size={13} color={colors.muted}>{text}</Txt></View>
                  </Row>
                ))}
              </View>
            </>
          ) : (
            <Row gap={10} style={{ alignItems: "flex-start" }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }}><Sparkle size={15} /></View>
              <View style={{ flex: 1, padding: 12, borderRadius: 16, borderTopLeftRadius: 6, backgroundColor: colors.card, boxShadow: shadow.card }}>
                <Txt w={600}>{questions[step - 1]}</Txt>
              </View>
            </Row>
          )}

          {step === 1 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {categories.map((c) => <Choice key={c.id} label={c.name} selected={c.id === categoryId} onPress={() => { setCategoryId(c.id); setStep(2); }} />)}
            </View>
          ) : null}
          {step === 2 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {districts.map((d) => <Choice key={d.id} label={d.name} selected={d.id === districtId} onPress={() => { setDistrictId(d.id); setStep(3); }} />)}
            </View>
          ) : null}
          {step === 3 ? <Field value={name} onChange={setName} placeholder="Ad Soyad" autoFocus /> : null}
          {step === 4 ? (
            <>
              <Field value={phone} onChange={setPhone} placeholder="05xx xxx xx xx" keyboard="phone-pad" autoFocus />
              <Txt size={12} color={colors.muted}>Numaran müşterilere gösterilmez; müşterilerinle FUWU numarası üzerinden konuşursun.</Txt>
            </>
          ) : null}
          {step === 5 ? (
            <View style={{ gap: 8 }}>
              {experience.map(([label, value]) => <Choice key={value} label={label} selected={years === value} onPress={() => { setYears(value); setStep(6); }} />)}
            </View>
          ) : null}
          {step === 6 ? (
            <View style={{ gap: 12 }}>
              <View style={{ borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card, padding: 16, gap: 10 }}>
                {[["Hizmet", category?.name ?? "-", 1], ["İlçe", district?.name ?? "-", 2], ["Ad soyad", name.trim(), 3], ["Telefon", `0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 8)} ${digits.slice(8)}`, 4]].map(([k, v, s]) => (
                  <Pressable key={String(k)} accessibilityRole="button" accessibilityLabel={`${k} değiştir`} onPress={() => setStep(Number(s))}>
                    <Row style={{ justifyContent: "space-between" }}><Txt size={13} color={colors.muted}>{k}</Txt><Row gap={6}><Txt w={600}>{v}</Txt><Icon name="edit-2" size={13} color={colors.muted} /></Row></Row>
                  </Pressable>
                ))}
              </View>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} onPress={() => setAccepted((a) => !a)} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <View style={{ width: 24, height: 24, borderRadius: 7, marginTop: 1, alignItems: "center", justifyContent: "center", backgroundColor: accepted ? colors.navy : "transparent", borderWidth: accepted ? 0 : 1.5, borderColor: "#C9C2B8" }}>
                  {accepted ? <Icon name="check" size={16} color="#FFFFFF" /> : null}
                </View>
                <Txt size={14} style={{ flex: 1 }}>Usta başvurusu aydınlatma metnini okudum.</Txt>
              </Pressable>
              <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/provider-application`)}><Txt size={14} w={700} style={{ textDecorationLine: "underline" }}>Aydınlatma metnini oku</Txt></Pressable>
              {!demo && !session ? <Txt size={13} color={colors.muted}>Göndermek için giriş yapman istenecek.</Txt> : null}
            </View>
          ) : null}
          {error ? <Txt size={14} color={colors.danger}>{error}</Txt> : null}
        </ScrollView>
      </KeyboardAvoidingView>
      {[0, 3, 4, 6].includes(step) ? (
        <BottomBar>
          <Button label={step === 0 ? "Başvuruya başla" : step === 6 ? "Başvuruyu gönder" : "Devam"} iconRight={step === 6 ? undefined : "arrow-right"} disabled={!canNext} loading={busy} onPress={next} />
        </BottomBar>
      ) : null}
    </SafeAreaView>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => ({ paddingHorizontal: 16, minHeight: 46, justifyContent: "center", borderRadius: 14, backgroundColor: selected ? colors.navy : colors.card, boxShadow: selected ? undefined : shadow.card, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <Txt w={600} color={selected ? "#FFFFFF" : colors.navy}>{label}</Txt>
    </Pressable>
  );
}

function Field({ value, onChange, placeholder, keyboard, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; keyboard?: "phone-pad"; autoFocus?: boolean }) {
  return (
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.muted} keyboardType={keyboard} autoFocus={autoFocus} maxLength={keyboard ? 16 : 80} autoComplete={keyboard ? "tel" : "name"}
      style={{ height: 56, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 16, fontFamily: fonts[500], fontSize: 17, color: colors.navy }} />
  );
}
