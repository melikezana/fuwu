import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import * as WebBrowser from "expo-web-browser";
import { Alert, Linking, Pressable, ScrollView, Switch, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Icon, Row, Txt, type IconName } from "@/components/ui";
import { API_URL, SUPPORT_EMAIL } from "@/lib/config";
import { deleteAccount } from "@/lib/account";
import { errorText } from "@/lib/api";
import { myRating } from "@/lib/contact";
import { displayPhone, fetchProfileState, setMarketing, type ProfileState } from "@/lib/profile";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors } from "@/theme";

function Item({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, height: 56, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={19} color={colors.navy} />
      <Txt w={500} style={{ flex: 1 }}>{label}</Txt>
      <Icon name="chevron-right" size={18} color={colors.muted} />
    </Pressable>
  );
}

export default function Account() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const demo = useCatalog((s) => s.catalog?.demo);
  const user = session?.user;
  const open = (path: string) => WebBrowser.openBrowserAsync(`${API_URL}${path}`);
  // Çift taraflı puanlama: ustalar da müşteriyi puanlar; müşteri kendi ortalamasını burada görür.
  const [rating, setRating] = useState<{ average: number; count: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Hesap silme iki adımlı onayla, uygulamanın içinden yapılır; süren sipariş varsa sunucu nedenini söyler.
  const removeAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      await signOut();
      Alert.alert("Hesabın silindi", "Kişisel verilerin silindi. Yasal olarak saklanması gereken sipariş ve fatura kayıtları yalnızca saklama süresi boyunca tutulur.");
    } catch (e) {
      Alert.alert("Hesap silinemedi", errorText(e));
    } finally { setDeleting(false); }
  };
  const confirmDelete = () => Alert.alert(
    "Hesabını sil",
    "Profilin, adreslerin, favorilerin ve Fuwi sohbetlerin silinir. Süren bir siparişin varsa önce tamamlanmalı ya da iptal edilmelidir.",
    [{ text: "Vazgeç", style: "cancel" }, { text: "Devam et", style: "destructive", onPress: () => Alert.alert("Emin misin?", "Bu işlem geri alınamaz.", [{ text: "Vazgeç", style: "cancel" }, { text: "Hesabımı sil", style: "destructive", onPress: () => void removeAccount() }]) }],
  );
  const [profile, setProfile] = useState<ProfileState | null>(null);
  const [marketingBusy, setMarketingBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    myRating().then((r) => { if (alive) setRating(r); }).catch(() => {});
    fetchProfileState().then((p) => { if (alive) setProfile(p); }).catch(() => {});
    return () => { alive = false; };
  }, [user]);
  const toggleMarketing = async (next: boolean) => {
    if (!profile || marketingBusy) return;
    setMarketingBusy(true);
    setProfile({ ...profile, marketing: next });
    const ok = await setMarketing(next);
    setMarketingBusy(false);
    if (!ok) { setProfile((p) => (p ? { ...p, marketing: !next } : p)); Alert.alert("Kaydedilemedi", "Tercihin kaydedilemedi. Biraz sonra tekrar dene."); }
  };
  const displayName = profile?.full_name || (user?.user_metadata?.full_name as string | undefined) || "FUWU hesabı";
  const phoneVerified = Boolean(user?.phone_confirmed_at);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 10, gap: 16 }}>
        <Txt size={30} w={800} style={{ letterSpacing: -1 }}>Hesabım</Txt>

        {user ? (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" }}>
              <Icon name="user" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Txt size={16} w={700}>{displayName}</Txt>
              <Txt size={13} color={colors.muted}>{user.phone ? displayPhone(user.phone) : user.email}</Txt>
              {profile?.needs_name ? (
                <Pressable accessibilityRole="button" onPress={() => router.push("/giris?step=name")} hitSlop={6}>
                  <Txt size={13} w={700} color={colors.orangeText}>Adını ekle</Txt>
                </Pressable>
              ) : null}
            </View>
            <View accessibilityLabel={rating ? `Müşteri puanın ${rating.average}, ${rating.count} değerlendirme` : "Yeni müşteri"} style={{ alignItems: "flex-end", gap: 2 }}>
              <Row gap={4}><Icon name="star" size={14} color={colors.orangeIcon} /><Txt size={15} w={800}>{rating ? rating.average.toLocaleString("tr-TR", { minimumFractionDigits: 1 }) : "Yeni"}</Txt></Row>
              <Txt size={11} color={colors.muted}>{rating ? `${rating.count} usta puanı` : "müşteri puanı"}</Txt>
            </View>
          </Card>
        ) : (
          <Card style={{ gap: 12 }}>
            <Txt size={16} w={700}>Giriş yap, siparişlerini takip et</Txt>
            <Txt size={14} color={colors.muted}>Numaranı yaz, gelen kodu gir. Şifre yok, hesabın saniyeler içinde açılır.</Txt>
            <Button label="Telefonla devam et" icon="smartphone" size="md" onPress={() => router.push("/giris")} disabled={demo} />
          </Card>
        )}

        {user && !demo && !phoneVerified ? (
          <Card label="Telefonunu doğrula" onPress={() => router.push("/giris?link=1")} style={{ flexDirection: "row", alignItems: "center", gap: 14, borderWidth: 1, borderColor: colors.orange }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.peach, alignItems: "center", justifyContent: "center" }}><Icon name="smartphone" size={20} color={colors.orangeIcon} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={16} w={800}>Telefonunu doğrula</Txt>
              <Txt size={13} color={colors.muted}>Sonraki girişlerde şifresiz, SMS koduyla girersin.</Txt>
            </View>
            <Icon name="chevron-right" size={20} color={colors.muted} />
          </Card>
        ) : null}

        {profile?.role === "provider" ? (
          <Card label="Usta Paneli" onPress={() => void open("/provider-dashboard")} style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.navy }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navy2, alignItems: "center", justifyContent: "center" }}><Icon name="briefcase" size={20} color="#FFFFFF" /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt size={16} w={800} color="#FFFFFF">Usta Paneli</Txt>
              <Txt size={13} color={colors.onNavyMuted}>Randevuların, takvimin, kapı kodu ve Face ID</Txt>
            </View>
            <Icon name="external-link" size={18} color={colors.onNavyMuted} />
          </Card>
        ) : null}

        {profile?.role === "provider" ? null : <Pressable accessibilityRole="button" onPress={() => router.push("/usta-ol")}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: 20, backgroundColor: colors.navy, opacity: pressed ? 0.85 : 1 })}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navy2, alignItems: "center", justifyContent: "center" }}><Icon name="tool" size={20} color="#FFFFFF" /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={16} w={800} color="#FFFFFF">{"Usta ol, FUWU'dan iş al"}</Txt>
            <Txt size={13} color={colors.onNavyMuted}>Birkaç adımda başvur · ödeme FUWU güvencesinde</Txt>
          </View>
          <Icon name="chevron-right" size={20} color={colors.onNavyMuted} />
        </Pressable>}

        <Card style={{ paddingVertical: 4, paddingHorizontal: 18 }}>
          <Item icon="clipboard" label="Siparişlerim" onPress={() => router.push("/siparisler")} />
          <Item icon="map-pin" label="Adreslerim" onPress={() => router.push("/adresler")} />
          <Item icon="shield" label="Paran nasıl güvende?" onPress={() => open("/guven")} />
          <Item icon="message-circle" label="Fuwi'ye sor" onPress={() => router.push("/fuwi")} />
          <Item icon="mail" label="Destek" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
          <Item icon="instagram" label="Instagram · @fuwuapp" onPress={() => Linking.openURL("https://instagram.com/fuwuapp")} />
        </Card>

        {user && profile ? (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 18 }}>
            <Icon name="bell" size={19} color={colors.navy} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt w={500}>Kampanya ve fırsatlar</Txt>
              <Txt size={12} color={colors.muted}>SMS ve e-posta. Sipariş bildirimleri bundan etkilenmez.</Txt>
            </View>
            <Switch value={profile.marketing} onValueChange={(v) => void toggleMarketing(v)} disabled={marketingBusy}
              trackColor={{ true: colors.cta, false: colors.line }} thumbColor="#FFFFFF" ios_backgroundColor={colors.line}
              accessibilityLabel="Kampanya ve fırsat bildirimleri" />
          </Card>
        ) : null}

        <Card style={{ paddingVertical: 4, paddingHorizontal: 18 }}>
          <Item icon="file-text" label="Kullanım şartları" onPress={() => open("/kullanim-sartlari")} />
          <Item icon="lock" label="KVKK aydınlatma metni" onPress={() => open("/kvkk")} />
          <Item icon="trash-2" label="Hesap ve veri silme" onPress={() => open("/hesap-silme")} />
        </Card>

        {user ? (
          <Button label="Çıkış yap" variant="secondary" size="md" icon="log-out" onPress={() => Alert.alert("Çıkış yap", "Hesabından çıkmak istiyor musun?", [{ text: "Vazgeç", style: "cancel" }, { text: "Çıkış yap", style: "destructive", onPress: () => void signOut() }])} />
        ) : null}
        {user && !demo ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Hesabımı sil" accessibilityState={{ busy: deleting }} disabled={deleting} onPress={confirmDelete} style={{ alignSelf: "center", padding: 10 }}>
            <Txt size={14} w={700} color={colors.danger}>{deleting ? "Hesabın siliniyor…" : "Hesabımı sil"}</Txt>
          </Pressable>
        ) : null}

        <Row style={{ justifyContent: "center" }}><Txt size={12} color={colors.muted}>FUWU · sürüm {Constants.expoConfig?.version ?? "1.0.0"}</Txt></Row>
      </ScrollView>
    </SafeAreaView>
  );
}
