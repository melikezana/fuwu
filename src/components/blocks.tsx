import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Animated, Platform, Pressable, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { categoryPhoto } from "@/lib/art";
import { duration, money } from "@/lib/format";
import { colors, shadow } from "@/theme";
import { Icon, Row, Txt, type IconName } from "./ui";

/** Yüklenirken içeriğin yerini tutan yumuşak nabız (spinner yerine). */
export function Skeleton({ width = "100%", height = 16, radius = 10, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const [pulse] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== "web" }),
      Animated.timing(pulse, { toValue: 0.55, duration: 650, useNativeDriver: Platform.OS !== "web" }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width, height, borderRadius: radius, backgroundColor: "#EEE7DE", opacity: pulse }, style]} />;
}

export function CategorySkeleton() {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }} accessibilityLabel="Kategoriler yükleniyor">
      {Array.from({ length: 8 }, (_, i) => (
        <View key={i} style={{ width: "25%", alignItems: "center", gap: 8, marginBottom: 16, paddingHorizontal: 5 }}>
          <Skeleton width="100%" height={76} radius={18} />
          <Skeleton width={48} height={10} />
        </View>
      ))}
    </View>
  );
}

/** Yatay hizmet kartı: gerçek iş fotoğrafı, ad, süre ve sabit fiyat. */
export function ServiceCard({ name, slug, priceMinor, minutes, onPress }: { name: string; slug?: string; priceMinor: number | null; minutes: number | null; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}${priceMinor ? `, ${money(priceMinor)}` : ""}`} onPress={onPress}
      style={({ pressed }) => ({ width: 210, borderRadius: 20, backgroundColor: colors.card, overflow: "hidden", boxShadow: shadow.card, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Image source={categoryPhoto(slug)} style={{ width: "100%", height: 124 }} contentFit="cover" transition={200} />
      <View style={{ padding: 14, gap: 6 }}>
        <Txt size={15} w={700} lines={1} style={{ letterSpacing: -0.2 }}>{name}</Txt>
        <Row style={{ justifyContent: "space-between" }}>
          {minutes ? <Row gap={4}><Icon name="clock" size={12} color={colors.muted} /><Txt size={12} color={colors.muted}>{duration(minutes)}</Txt></Row> : <View />}
          {priceMinor ? <Txt size={15} w={800}>{money(priceMinor)}</Txt> : null}
        </Row>
      </View>
    </Pressable>
  );
}

/** FUWU güvencesi: web'de gerçekten çalışan dört kural. */
export function TrustGrid() {
  const items: [IconName, string, string][] = [
    ["tag", "Sabit fiyat", "Toplamı ödemeden önce görürsün."],
    ["shield", "Önce iş, sonra ödeme", "İş bitip sen onaylamadan ustaya para geçmez."],
    ["user-check", "Kimliği doğrulanmış usta", "Ad ve fotoğrafla karşılaştırırsın."],
    ["map-pin", "Konum ve kodla başlar", "Yan yana gelince kapı kodu belirir."],
  ];
  return (
    <View style={{ borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 16 }}>
      {items.map(([icon, title, text], i) => (
        <Row key={title} gap={14} style={{ paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.lineSoft }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={16} color={colors.navy} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={14} w={700}>{title}</Txt>
            <Txt size={13} color={colors.muted}>{text}</Txt>
          </View>
        </Row>
      ))}
    </View>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={{ borderRadius: 18, backgroundColor: colors.card, overflow: "hidden", boxShadow: shadow.card }}>
      {items.map((item, i) => {
        const expanded = open === i;
        return (
          <View key={item.q} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.lineSoft }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : i)} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, minHeight: 52 }}>
              <Txt size={14} w={700} style={{ flex: 1 }}>{item.q}</Txt>
              <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
            </Pressable>
            {expanded ? <Txt size={14} color={colors.muted} style={{ paddingHorizontal: 14, paddingBottom: 14 }}>{item.a}</Txt> : null}
          </View>
        );
      })}
    </View>
  );
}

/** "Sonra ne olacak?" — ödeme öncesi tereddüdü azaltan adımlar. */
export function NextSteps() {
  const steps: [IconName, string][] = [
    ["credit-card", "Ödemen FUWU güvencesine alınır."],
    ["calendar", "Randevun ustanın takviminde kesinleşir."],
    ["map-pin", "Usta yanına gelince, ikinizin de konumu açıkken kapı kodu belirir."],
    ["check-circle", "İş bitince adreste onaylarsın; ödeme ustaya o zaman geçer."],
  ];
  return (
    <View style={{ gap: 12, padding: 16, borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card }}>
      <Txt w={800}>Sonra ne olacak?</Txt>
      {steps.map(([icon, text], i) => (
        <Row key={text} gap={12} style={{ alignItems: "flex-start" }}>
          <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name={icon} size={15} color={colors.navy} />
          </View>
          <Txt size={14} style={{ flex: 1, paddingTop: 5 }}>{`${i + 1}. ${text}`}</Txt>
        </Row>
      ))}
    </View>
  );
}
