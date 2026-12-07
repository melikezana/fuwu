import { Redirect, Tabs } from "expo-router";
import { TabBar } from "@/components/TabBar";
import { readPref } from "@/lib/prefs";
import { colors } from "@/theme";

export default function TabsLayout() {
  // İlk açılışta kısa karşılama (3 adım) gösterilir.
  if (!readPref<boolean>("onboarded", false)) return <Redirect href="/hosgeldin" />;

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="kesfet" />
      <Tabs.Screen name="fuwi" />
      <Tabs.Screen name="siparisler" />
      <Tabs.Screen name="hesabim" />
    </Tabs>
  );
}
