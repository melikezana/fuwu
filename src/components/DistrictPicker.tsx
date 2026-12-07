import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { District } from "@/lib/types";
import { colors, fonts } from "@/theme";
import { Icon, IconButton, Row, Txt } from "./ui";

/** "Konumumu kullan" seçeneği (verilirse listenin üstünde): GPS'ten ilçeyi bulur. */
type LocateOption = { label: string; busyLabel: string; busy: boolean; error?: string | null; note?: string; onPress: () => void };

export function DistrictPicker({ visible, districts, selectedId, onSelect, onClose, locate, title = "Hizmet ilçesi", searchLabel = "İlçe ara" }: {
  visible: boolean; districts: District[]; selectedId: string | null; onSelect: (d: District) => void; onClose: () => void;
  locate?: LocateOption; title?: string; searchLabel?: string;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const term = q.trim().toLocaleLowerCase("tr-TR");
    return term ? districts.filter((d) => d.name.toLocaleLowerCase("tr-TR").includes(term)) : districts;
  }, [q, districts]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom"]}>
        <Row style={{ paddingHorizontal: 20, paddingVertical: 12, justifyContent: "space-between" }}>
          <Txt size={20} w={800}>{title}</Txt>
          <IconButton name="x" label="Kapat" onPress={onClose} />
        </Row>
        {locate ? (
          <View style={{ marginHorizontal: 20, marginBottom: 12, gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ busy: locate.busy }} onPress={locate.onPress} disabled={locate.busy}
              style={({ pressed }) => ({ minHeight: 54, borderRadius: 27, backgroundColor: colors.cta, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, opacity: pressed ? 0.9 : 1 })}>
              {locate.busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="navigation" size={18} color="#FFFFFF" />}
              <Txt size={16} w={800} color="#FFFFFF">{locate.busy ? locate.busyLabel : locate.label}</Txt>
            </Pressable>
            {locate.error ? <Txt size={13} color={colors.danger}>{locate.error}</Txt> : null}
            {locate.note ? <Txt size={12} color={colors.muted}>{locate.note}</Txt> : null}
          </View>
        ) : null}
        <View style={{ marginHorizontal: 20, marginBottom: 8, height: 50, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10 }}>
          <Icon name="search" size={18} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={searchLabel}
            placeholderTextColor={colors.muted}
            accessibilityLabel={searchLabel}
            style={{ flex: 1, fontFamily: fonts[400], fontSize: 15, color: colors.navy }}
          />
        </View>
        <FlatList
          data={list}
          keyExtractor={(d) => d.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const selected = item.id === selectedId;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => { onSelect(item); onClose(); }}
                style={{ height: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.lineSoft }}
              >
                <Txt size={16} w={selected ? 700 : 500}>{item.name}</Txt>
                {selected ? <Icon name="check" size={20} color={colors.navy} /> : null}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}
