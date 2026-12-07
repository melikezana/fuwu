import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DistrictPicker } from "@/components/DistrictPicker";
import { Button, Card, Chip, Header, Icon, Loading, Message, Notice, Row, Txt } from "@/components/ui";
import { addAddress, deleteAddress, listAddresses, type SavedAddress } from "@/lib/addresses";
import { errorText } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors, fonts } from "@/theme";

const labels = ["Ev", "İş", "Annemler"];

export default function Addresses() {
  const router = useRouter();
  const session = useAuth((s) => s.session);
  const catalog = useCatalog((s) => s.catalog);
  const [items, setItems] = useState<SavedAddress[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("Ev");
  const [districtId, setDistrictId] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setItems(await listAddresses()); } catch (e) { setError(errorText(e)); setItems([]); }
  }, []);
  // Ekran açılınca adresler sunucudan okunur (veri yükleme etkisi).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (session) void load(); }, [session, load]);

  if (!session) return <SafeAreaView style={{ flex: 1 }}><Header title="Adreslerim" /><Message icon="map-pin" title="Adreslerin için giriş yap" action="Giriş yap" onAction={() => router.push("/giris")} /></SafeAreaView>;

  const districtName = (id: string) => catalog?.districts.find((d) => d.id === id)?.name ?? "İstanbul";

  const save = async () => {
    if (!districtId) return;
    setBusy(true); setError("");
    try {
      await addAddress({ label, districtId, address });
      setAdding(false); setAddress(""); await load();
    } catch { setError("Adres kaydedilemedi. Adres en az 10 karakter olmalı."); }
    finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
      <Header title="Adreslerim" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          {items === null ? <View style={{ height: 160 }}><Loading /></View> : null}
          {items?.map((a) => (
            <Card key={a.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}>
                <Icon name={a.label === "İş" ? "briefcase" : "home"} size={18} color={colors.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt w={700}>{a.label} · {districtName(a.district_id)}</Txt>
                <Txt size={13} color={colors.muted} lines={2}>{a.address}</Txt>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`${a.label} adresini sil`} hitSlop={10} onPress={async () => { await deleteAddress(a.id).catch(() => {}); void load(); }}>
                <Icon name="trash-2" size={19} color={colors.muted} />
              </Pressable>
            </Card>
          ))}
          {items && !items.length && !adding ? <Txt color={colors.muted} center style={{ paddingVertical: 16 }}>Henüz kayıtlı adresin yok.</Txt> : null}

          {adding ? (
            <Card style={{ gap: 12 }}>
              <Txt w={800}>Yeni adres</Txt>
              <Row gap={8}>{labels.map((l) => <Chip key={l} label={l} selected={label === l} onPress={() => setLabel(l)} />)}</Row>
              <Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={{ height: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Txt color={districtId ? colors.navy : colors.muted}>{districtId ? districtName(districtId) : "İlçe seç"}</Txt>
                <Icon name="chevron-down" size={18} />
              </Pressable>
              <TextInput value={address} onChangeText={setAddress} multiline maxLength={1000} placeholder="Mahalle, sokak, bina no, kat ve daire" placeholderTextColor={colors.muted} accessibilityLabel="Açık adres"
                style={{ minHeight: 84, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, fontFamily: fonts[400], fontSize: 15, color: colors.navy, textAlignVertical: "top" }} />
              <Button label="Kaydet" size="md" loading={busy} disabled={!districtId || address.trim().length < 10} onPress={save} />
            </Card>
          ) : (
            <Button label="Yeni adres ekle" icon="plus" variant="secondary" size="md" onPress={() => setAdding(true)} />
          )}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </ScrollView>
      </KeyboardAvoidingView>
      <DistrictPicker visible={picker} districts={catalog?.districts ?? []} selectedId={districtId} onSelect={(d) => setDistrictId(d.id)} onClose={() => setPicker(false)} />
    </SafeAreaView>
  );
}
