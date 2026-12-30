import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SecretaryCard } from "@/components/SecretaryCard";
import { Card, Icon, Loading, Message, Row, Txt } from "@/components/ui";
import { errorText } from "@/lib/api";
import { listOrders, statusText } from "@/lib/commerce";
import { appointment, money } from "@/lib/format";
import { buildCustomerAgenda, type SecretaryExtra, type SecretaryThread } from "@/lib/secretary";
import { loadSecretaryExtras } from "@/lib/secretary-data";
import type { Order } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useCatalog } from "@/store/catalog";
import { useDemoOrders } from "@/store/demoOrders";
import { colors } from "@/theme";

const tone = (s: Order["status"]) =>
  ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(s) ? { bg: colors.navy, fg: "#FFFFFF" }
  : s === "COMPLETED" ? { bg: colors.mint, fg: colors.greenDark }
  : ["PAYMENT_FAILED", "DISPUTED"].includes(s) ? { bg: colors.dangerBg, fg: colors.danger }
  : { bg: "#EEF0F3", fg: colors.muted };

export default function Orders() {
  const router = useRouter();
  const session = useAuth((s) => s.session);
  const catalog = useCatalog((s) => s.catalog);
  const demo = catalog?.demo;
  // Tekrar sipariş: aynı paket hâlâ satıştaysa hizmet sayfasına götürür (TaskRabbit / Urban Company "rebook").
  const rebookId = (o: Order) => catalog?.offers.find((x) => x.id === o.offering_id)?.service_id ?? catalog?.services.find((sv) => sv.name === o.service_name)?.id;
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const demoOrders = useDemoOrders((s) => s.orders);
  // Sekreter kartı: ek iş önerisi ve okunmamış mesaj siparişlerden ayrı okunur; okunamazsa kart siparişlerle yetinir.
  const [side, setSide] = useState<{ extras: SecretaryExtra[]; threads: SecretaryThread[] }>({ extras: [], threads: [] });
  // Notların "şimdi"si ekran her açıldığında ve yenilendiğinde tazelenir (çizim sırasında saat okunmaz).
  const [now, setNow] = useState(0);
  const load = useCallback(async () => {
    if (!session) return;
    setError("");
    try {
      const list = await listOrders();
      setOrders(list);
      setSide(await loadSecretaryExtras(list).catch(() => ({ extras: [], threads: [] })));
    } catch (e) { setError(errorText(e)); }
  }, [session]);

  useFocusEffect(useCallback(() => { setNow(Date.now()); void load(); }, [load]));

  const body = () => {
    const list = demo ? demoOrders : orders;
    if (demo && !demoOrders.length) return <Message icon="clipboard" title="Henüz siparişin yok" text="Demo modunda örnek sipariş verip takibi deneyebilirsin." action="Hizmetlere göz at" onAction={() => router.push("/kesfet")} />;
    if (!session && !demo) return <Message icon="clipboard" title="Siparişlerini görmek için giriş yap" action="Giriş yap" onAction={() => router.push("/giris")} />;
    if (error && !list) return <Message icon="wifi-off" title="Siparişler yüklenemedi" text={error} action="Tekrar dene" onAction={load} />;
    if (!list) return <Loading />;
    if (!list.length) return <Message icon="clipboard" title="Henüz siparişin yok" text="Hizmetini seç, saatini al, güvenle öde." action="Hizmetlere göz at" onAction={() => router.push("/kesfet")} />;
    return (
      <FlatList
        data={list}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: 20, gap: 12 }}
        ListHeaderComponent={now ? <SecretaryCard agenda={buildCustomerAgenda({ now, orders: list, extras: demo ? [] : side.extras, threads: demo ? [] : side.threads })} /> : undefined}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); setNow(Date.now()); await load(); setRefreshing(false); }} tintColor={colors.muted} />}
        renderItem={({ item }) => {
          const t = tone(item.status);
          return (
            <Card onPress={() => router.push({ pathname: "/siparis/[id]", params: { id: item.id } })} label={`${item.service_name}, ${statusText[item.status]}`} style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <View style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: t.bg, justifyContent: "center" }}>
                  <Txt size={12} w={700} color={t.fg}>{statusText[item.status]}</Txt>
                </View>
                <Txt w={700}>{money(item.total_minor)}</Txt>
              </Row>
              <Txt size={16} w={700}>{item.service_name}{item.variant_name ? ` · ${item.variant_name}` : ""}</Txt>
              <Row gap={6}><Icon name="calendar" size={14} color={colors.muted} /><Txt size={13} color={colors.muted}>{appointment(item.starts_at)}</Txt></Row>
              <Row gap={6}><Icon name="user" size={14} color={colors.muted} /><Txt size={13} color={colors.muted}>{item.provider_name} · {item.district_name}</Txt></Row>
              {["COMPLETED", "CANCELLED", "REFUNDED"].includes(item.status) && rebookId(item) ? (
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/hizmet/[id]", params: { id: rebookId(item)! } })} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, marginTop: 4 }}>
                  <Icon name="repeat" size={14} color={colors.navy} />
                  <Txt size={13} w={600}>Tekrar sipariş ver</Txt>
                </Pressable>
              ) : null}
            </Card>
          );
        }}
      />
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Txt size={30} w={800} style={{ paddingHorizontal: 20, paddingTop: 10, letterSpacing: -1 }}>Siparişlerim</Txt>
      {body()}
    </SafeAreaView>
  );
}
