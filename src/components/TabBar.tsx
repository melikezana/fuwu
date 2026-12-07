import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/tabs";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HOME_TEXT, useLang } from "@/lib/lang";
import { colors } from "@/theme";
import { Txt } from "./ui";

type Ion = ComponentProps<typeof Ionicons>["name"];
type TabName = "index" | "kesfet" | "fuwi" | "siparisler" | "hesabim";
const tabs: Record<string, { name: TabName; icon: Ion; active: Ion }> = {
  index: { name: "index", icon: "home-outline", active: "home" },
  kesfet: { name: "kesfet", icon: "search-outline", active: "search" },
  fuwi: { name: "fuwi", icon: "sparkles-outline", active: "sparkles" },
  siparisler: { name: "siparisler", icon: "receipt-outline", active: "receipt" },
  hesabim: { name: "hesabim", icon: "person-outline", active: "person" },
};

/** Düz, sakin alt menü: seçili sekme lacivert, üstünde ince turuncu çizgi; ortada öne çıkan Fuwi düğmesi. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const labels = HOME_TEXT[useLang((s) => s.lang)].tabs;
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: "row", backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 10) }}
    >
      {state.routes.map((route, index) => {
        const tab = tabs[route.name];
        if (!tab) return null;
        const label = labels[tab.name];
        const focused = state.index === index;
        const onPress = () => {
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        if (route.name === "fuwi") {
          // Orta düğme: Fuwi asistanı (yaz, konuş ya da fotoğraf çek; "usta olmak istiyorum" gibi akışları da başlatır).
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={labels.assistant} accessibilityState={{ selected: focused }} onPress={onPress} style={{ flex: 1, alignItems: "center", gap: 3 }}>
              <View style={{ marginTop: -18, width: 52, height: 52, borderRadius: 26, backgroundColor: colors.navy, borderWidth: 4, borderColor: colors.card, alignItems: "center", justifyContent: "center", boxShadow: "0px 6px 16px rgba(24, 32, 51, 0.22)" }}>
                <Ionicons name="sparkles" size={21} color={focused ? colors.orange : "#FFFFFF"} />
              </View>
              <Txt size={11} w={focused ? 700 : 600} color={colors.navy} lines={1}>{label}</Txt>
            </Pressable>
          );
        }
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={onPress} style={{ flex: 1, alignItems: "center", gap: 3, paddingTop: 6 }}>
            <View style={{ position: "absolute", top: -6, width: 22, height: 2, borderRadius: 1, backgroundColor: focused ? colors.orange : "transparent" }} />
            <Ionicons name={focused ? tab.active : tab.icon} size={23} color={focused ? colors.navy : colors.muted} />
            <Txt size={11} w={focused ? 700 : 500} color={focused ? colors.navy : colors.muted} lines={1}>{label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
