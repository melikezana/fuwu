import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, useFonts } from "@expo-google-fonts/inter";
import * as Notifications from "expo-notifications";
import { Stack, useRootNavigationState, useRouter, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { OfflineBanner } from "@/components/OfflineBanner";
import { Message } from "@/components/ui";
import { startMonitoring, wrapRoot } from "@/lib/monitoring";
import { openWebSignedIn } from "@/lib/web";
import { pathFromNotification, providerOrderFromPath, registerForPush } from "@/lib/push";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { colors } from "@/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});
startMonitoring();

// Beklenmeyen çalışma hatası: beyaz ekran yerine Türkçe açıklama ve "Tekrar dene". Hata metni kullanıcıya gösterilmez (Sentry'ye gider).
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  // Kök düzende SafeAreaProvider henüz kurulu olmayabilir; kendi sağlayıcısını taşır.
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Message icon="alert-circle" title="Bir şeyler ters gitti" text="Ekran yüklenemedi. Tekrar denediğinde düzelmezse uygulamayı kapatıp aç." action="Tekrar dene" onAction={retry} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const init = useAuth((s) => s.init);
  const loadCatalog = useCatalog((s) => s.load);

  const router = useRouter();
  const signedIn = useAuth((s) => Boolean(s.session));
  const authReady = useAuth((s) => s.ready);
  const navReady = Boolean(useRootNavigationState()?.key);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const handled = useRef<string | null>(null);

  useEffect(() => init(), [init]);
  // İzin daha önce verildiyse token sessizce yenilenir; izin burada sorulmaz.
  useEffect(() => { if (signedIn) void registerForPush({ prompt: false }); }, [signedIn]);
  // Bildirime dokununca ilgili sipariş/mesaj ekranı. Uygulama kapalıyken açıldıysa yönlendirme, gezinti ve
  // oturum hazır olana kadar bekletilir (hazır olmadan router.push sessizce yutuluyordu: "bastım, sayfa değişmedi").
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      const id = response?.notification.request.identifier ?? null;
      if (!response || (id && handled.current === id)) return;
      handled.current = id;
      const path = pathFromNotification(response.notification.request.content.data);
      if (path) setPendingPath(path);
    };
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!pendingPath || !navReady || !authReady) return;
    const path = pendingPath;
    const providerOrder = providerOrderFromPath(path);
    // Oturum yoksa giriş ekranı; giriş sonrası aynı sipariş/mesaj açılır.
    const target = signedIn ? path : `/giris?next=${encodeURIComponent(path)}`;
    const timer = setTimeout(() => {
      setPendingPath((current) => (current === path ? null : current));
      if (providerOrder) { void openWebSignedIn(`/orders/${providerOrder}`); return; }
      router.push(target as never);
    }, 0);
    return () => clearTimeout(timer);
  }, [pendingPath, navReady, authReady, signedIn, router]);
  useEffect(() => { void loadCatalog(); }, [loadCatalog]);
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <OfflineBanner />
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

export default wrapRoot(RootLayout);
