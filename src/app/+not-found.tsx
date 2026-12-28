import { Link, Stack } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Message } from "@/components/ui";
import { colors } from "@/theme";

// Bildirimden ya da eski bir bağlantıdan gelen bilinmeyen yol: boş ekran yerine yön verir.
export default function NotFound() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Message icon="info" title="Bu sayfa bulunamadı" text="Bağlantı eski olabilir ya da sipariş kaldırılmış olabilir." />
      <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
        <Link href="/" asChild><Button label="Ana sayfaya dön" onPress={() => {}} /></Link>
      </View>
    </View>
  );
}
