import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from "@expo-google-fonts/inter";
import * as Notifications from "expo-notifications";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { API_URL } from "@/lib/config";
import { pathFromNotification, providerOrderFromPath, registerForPush } from "@/lib/push";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors } from "@/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const init = useAuth((s) => s.init);
  const loadCatalog = useCatalog((s) => s.load);

  const router = useRouter();
  const signedIn = useAuth((s) => Boolean(s.session));

  useEffect(() => init(), [init]);
  // İzin daha önce verildiyse token sessizce yenilenir; izin burada sorulmaz.
  useEffect(() => { if (signedIn) void registerForPush({ prompt: false }); }, [signedIn]);
  // Bildirime dokununca ilgili sipariş/mesaj ekranı (uygulama kapalıyken açıldıysa da).
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      const path = pathFromNotification(response?.notification.request.content.data);
      if (!path) return;
      const providerOrder = providerOrderFromPath(path);
      if (providerOrder) { void WebBrowser.openBrowserAsync(`${API_URL}/orders/${providerOrder}`); return; }
      router.push(path as never);
    };
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);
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
