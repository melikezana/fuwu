import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorText } from "@/lib/api";
import { reportOrder, type ReportKind } from "@/lib/contact";
import { colors, fonts } from "@/theme";
import { Button, Chip, IconButton, Notice, Row, Txt } from "./ui";

const KINDS: { kind: ReportKind; label: string }[] = [
  { kind: "safety", label: "Güvenlik sorunu" },
  { kind: "complaint", label: "Uygunsuz davranış" },
  { kind: "no_show", label: "Gelmedi" },
  { kind: "unreachable", label: "Ulaşılamıyor" },
];

/**
 * Sipariş içi şikâyet (App Store 1.2: kullanıcı içeriğini ve kullanıcıyı bildirme). Bildirim FUWU güven ekibine düşer;
 * karşı taraf bildirimi görmez. Güvenlik sorunu seçilirse mesajlaşma ve arama ekip incelemesine alınır.
 */
export function ReportSheet({ orderId, visible, onClose, otherName }: { orderId: string; visible: boolean; onClose: () => void; otherName: string }) {
  const [kind, setKind] = useState<ReportKind>("complaint");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const ready = reason.trim().length >= 10;

  const close = () => { setState(null); setReason(""); onClose(); };
  const send = async () => {
    if (!ready || busy) return;
    setBusy(true); setState(null);
    try {
      await reportOrder(orderId, kind, reason.trim());
      setState({ tone: "success", text: "Bildirimin FUWU güven ekibine ulaştı. İnceleyip sana dönüş yapacağız." });
      setReason("");
    } catch (e) {
      setState({ tone: "error", text: errorText(e) });
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Row style={{ paddingHorizontal: 20, paddingVertical: 12, justifyContent: "space-between" }}>
            <Txt size={20} w={800}>Şikâyet et</Txt>
            <IconButton name="x" label="Kapat" onPress={close} />
          </Row>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
            <Txt size={14} color={colors.muted}>{`${otherName} ile ilgili yaşadığın sorunu FUWU güven ekibine bildir. Bildirimin karşı tarafa gösterilmez. Acil bir tehlike varsa 112'yi ara.`}</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {KINDS.map((k) => <Chip key={k.kind} label={k.label} selected={kind === k.kind} onPress={() => setKind(k.kind)} />)}
            </View>
            <TextInput value={reason} onChangeText={setReason} multiline maxLength={2000} placeholder="Ne oldu? Kısaca anlat (en az 10 karakter)" placeholderTextColor={colors.muted} accessibilityLabel="Şikâyet açıklaması"
              style={{ minHeight: 130, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, padding: 14, textAlignVertical: "top", fontFamily: fonts[400], fontSize: 15, color: colors.navy }} />
            {state ? <Notice tone={state.tone}>{state.text}</Notice> : null}
            <Button label={busy ? "Gönderiliyor…" : "Bildirimi gönder"} onPress={send} disabled={!ready || busy} loading={busy} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
