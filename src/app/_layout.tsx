import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors } from "@/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const init = useAuth((s) => s.init);
  const loadCatalog = useCatalog((s) => s.load);

  useEffect(() => init(), [init]);
  useEffect(() => { void loadCatalog(); }, [loadCatalog]);
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "slide_from_right" }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="hosgeldin" options={{ animation: "fade", gestureEnabled: false }} />
        <Stack.Screen name="adresler" />
        <Stack.Screen name="giris" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="belge" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
        <Stack.Screen name="usta-ol" options={{ animation: "slide_from_bottom", gestureEnabled: true }} />
        <Stack.Screen name="mesaj/[id]" />
        <Stack.Screen name="usta/[id]" />
      </Stack>
    </SafeAreaProvider>
  );
}
