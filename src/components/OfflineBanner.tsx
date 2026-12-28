import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Txt } from "@/components/ui";
import { useOnline } from "@/lib/online";
import { colors } from "@/theme";

// Bağlantı kopunca tek satır: ne olduğu ve ne yapılacağı. Dönünce kendiliğinden kalkar.
export function OfflineBanner() {
  const online = useOnline();
  const insets = useSafeAreaInsets();
  if (online) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ paddingTop: insets.top, backgroundColor: colors.navy, paddingHorizontal: 16, paddingBottom: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="alert-circle" size={16} color="#FFFFFF" />
      <Txt size={13} w={600} color="#FFFFFF">İnternet bağlantısı yok. Bağlantı gelince kaldığın yerden devam edersin.</Txt>
    </View>
  );
}
