import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { categoryPhoto } from "@/lib/art";
import { duration, money } from "@/lib/format";
import type { Category } from "@/lib/types";
import { colors, shadow } from "@/theme";
import { Icon, Row, Txt } from "./ui";

/** Sitedeki logo: FUWU, turuncu son U, altında turuncu çizgi ve HİZMET. Koyu zeminde `light`. */
export function Logo({ light, size = 25 }: { light?: boolean; size?: number }) {
  const ink = light ? "#FFFFFF" : colors.navy;
  return (
    <View accessibilityRole="header" accessibilityLabel="FUWU Hizmet" style={{ gap: 4 }}>
      <Txt size={size} w={800} color={ink} style={{ letterSpacing: 2, lineHeight: size + 1 }}>
        FUW<Txt size={size} w={800} color={colors.orange} style={{ letterSpacing: 2, lineHeight: size + 1 }}>U</Txt>
      </Txt>
      <Row gap={6}>
        <View style={{ width: Math.round(size * 1.2), height: 4, borderRadius: 2, backgroundColor: colors.orange }} />
        <Txt size={9} w={700} color={ink} style={{ letterSpacing: 2, lineHeight: 11 }}>HİZMET</Txt>
      </Row>
    </View>
  );
}

export const shortName = (name: string) => name.replace(/\s*\(.*\)$/, "").replace(/ Hizmeti$/, "").replace(/ Badana$/, "").replace(/^Mobilya /, "").replace(/ & Beyaz Eşya$/, "").replace(/ Yıkama$/, "");

/** Kategori kutucuğu: gerçek iş fotoğrafı, altında kısa ad (4 sütun). */
export function CategoryTile({ category }: { category: Category }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={category.name}
      onPress={() => router.push({ pathname: "/kategori/[slug]", params: { slug: category.slug } })}
      style={({ pressed }) => ({ width: "25%", paddingHorizontal: 5, marginBottom: 16, gap: 7, alignItems: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      <View style={{ width: "100%", aspectRatio: 1, borderRadius: 18, overflow: "hidden", backgroundColor: colors.lineSoft }}>
        <Image source={categoryPhoto(category.slug)} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={200} />
      </View>
      <Txt size={12} w={600} lines={1} center color={colors.navy2}>{shortName(category.name)}</Txt>
    </Pressable>
  );
}

export function AllTile({ onPress, count }: { onPress: () => void; count?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Tüm kategoriler"
      onPress={onPress}
      style={({ pressed }) => ({ width: "25%", paddingHorizontal: 5, marginBottom: 16, gap: 7, alignItems: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      <View style={{ width: "100%", aspectRatio: 1, borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card, alignItems: "center", justifyContent: "center", gap: 2 }}>
        <Icon name="grid" size={20} color={colors.navy} />
        {count ? <Txt size={11} w={600} color={colors.muted}>{`+${count}`}</Txt> : null}
      </View>
      <Txt size={12} w={600} color={colors.navy2}>Tümü</Txt>
    </Pressable>
  );
}

/** Hizmet satırı: ad, kısa açıklama, süre; sağda fiyat. */
export function ServiceRow({ name, description, priceMinor, minutes, onPress }: { name: string; description: string; priceMinor: number | null; minutes: number | null; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}${priceMinor ? `, ${money(priceMinor)}` : ""}`}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 16, backgroundColor: pressed ? colors.bg : colors.card })}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Txt size={16} w={700} style={{ letterSpacing: -0.2 }}>{name}</Txt>
        {description ? <Txt size={13} color={colors.muted} lines={2}>{description}</Txt> : null}
        <Row gap={6} style={{ marginTop: 2 }}>
          {minutes ? <><Icon name="clock" size={12} color={colors.muted} /><Txt size={12} w={500} color={colors.muted}>{duration(minutes)}</Txt></> : null}
          {minutes ? <Txt size={12} color={colors.line}>•</Txt> : null}
          <Txt size={12} w={500} color={colors.muted}>{priceMinor ? "Sabit fiyat" : "Takvim açılıyor"}</Txt>
        </Row>
      </View>
      <Row gap={6}>
        {priceMinor ? <Txt size={16} w={700}>{money(priceMinor)}</Txt> : null}
        <Icon name="chevron-right" size={18} color={colors.muted} />
      </Row>
    </Pressable>
  );
}

export function DemoBanner({ text = "Demo · örnek fiyatlar, gerçek sipariş alınmaz" }: { text?: string }) {
  return (
    <Row gap={8} style={{ alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.lineSoft }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.orange }} />
      <Txt size={12} w={600} color={colors.muted}>{text}</Txt>
    </Row>
  );
}
