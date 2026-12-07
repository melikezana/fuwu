import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Fragment } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ServiceRow } from "@/components/brand";
import { Divider, Header, Icon, IconButton, Loading, Message, Row, Sparkle, Txt } from "@/components/ui";
import { categoryPhoto } from "@/lib/art";
import { shortestDuration, startingPrice } from "@/lib/catalog";
import { useCatalog } from "@/store/catalog";
import { colors, photoShade, shadow } from "@/theme";

export default function CategoryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const catalog = useCatalog((s) => s.catalog);
  if (!catalog) return <SafeAreaView style={{ flex: 1 }}><Loading /></SafeAreaView>;

  const category = catalog.categories.find((c) => c.slug === slug);
  if (!category) return <SafeAreaView style={{ flex: 1 }}><Header /><Message icon="search" title="Kategori bulunamadı" action="Keşfet'e dön" onAction={() => router.replace("/kesfet")} /></SafeAreaView>;

  // Satışta olan (ustası ve fiyatı belli) hizmetler önce gelir.
  const services = catalog.services
    .filter((s) => s.category_id === category.id)
    .sort((a, b) => Number(startingPrice(catalog, b.id) != null) - Number(startingPrice(catalog, a.id) != null) || a.name.localeCompare(b.name, "tr"));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 36 }}>
        <View style={{ height: 250 + insets.top, backgroundColor: colors.navy }}>
          <Image source={categoryPhoto(category.slug)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          <View style={[StyleSheet.absoluteFill, { backgroundImage: photoShade }]} />
          <IconButton name="chevron-left" label="Geri" round onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ position: "absolute", top: insets.top + 8, left: 16 }} />
          <View style={{ position: "absolute", left: 20, right: 20, bottom: 20, gap: 6 }}>
            <Txt size={30} w={800} color="#FFFFFF" style={{ letterSpacing: -1, lineHeight: 34 }}>{category.name}</Txt>
            <Txt size={14} color={colors.onNavyMuted} lines={2}>{category.description || "Paketini seç, ekstranı ekle, ustanın boş saatinden randevunu al."}</Txt>
          </View>
        </View>

        <View style={{ padding: 20, gap: 16 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt size={13} w={600} color={colors.muted}>{`${services.length} hizmet`}</Txt>
            <Row gap={6}><Icon name="tag" size={13} color={colors.green} /><Txt size={13} w={600} color={colors.muted}>Fiyatlar sabit</Txt></Row>
          </Row>

          {services.length ? (
            <View style={{ borderRadius: 20, backgroundColor: colors.card, overflow: "hidden", boxShadow: shadow.card }}>
              {services.map((s, i) => (
                <Fragment key={s.id}>
                  {i ? <View style={{ paddingLeft: 16 }}><Divider /></View> : null}
                  <ServiceRow name={s.name} description={s.description} priceMinor={startingPrice(catalog, s.id)} minutes={shortestDuration(catalog, s.id)} onPress={() => router.push({ pathname: "/hizmet/[id]", params: { id: s.id } })} />
                </Fragment>
              ))}
            </View>
          ) : (
            <Txt color={colors.muted} center style={{ paddingVertical: 24 }}>Bu kategoride hizmetler yakında açılıyor.</Txt>
          )}

          <Pressable accessibilityRole="button" onPress={() => router.push("/fuwi")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20, backgroundColor: colors.navy, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.navy2, alignItems: "center", justifyContent: "center" }}><Sparkle size={19} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt w={700} color="#FFFFFF">Hangisi lazım, emin değil misin?</Txt>
              <Txt size={13} color={colors.onNavyMuted}>Fotoğrafını çek, Fuwi AI doğru hizmeti bulsun.</Txt>
            </View>
            <Icon name="arrow-right" size={18} color={colors.onNavyMuted} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
