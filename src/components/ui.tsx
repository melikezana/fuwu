import { Feather, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, shadow, type Weight } from "@/theme";

export type IconName = ComponentProps<typeof Feather>["name"];

export function Txt({
  children, size = 15, w = 400, color = colors.navy, style, lines, center, tabular,
}: { children: ReactNode; size?: number; w?: Weight; color?: string; style?: StyleProp<TextStyle>; lines?: number; center?: boolean; tabular?: boolean }) {
  return (
    <Text
      numberOfLines={lines}
      // tabular: fiyat, sayaç ve kod gibi değişen rakamlar eşit genişlikte basılır; satır zıplamaz.
      style={[{ fontFamily: fonts[w], fontSize: size, color, lineHeight: Math.round(size * 1.32) }, center && { textAlign: "center" }, tabular && { fontVariant: ["tabular-nums"] }, style]}
    >
      {children}
    </Text>
  );
}

export function Icon({ name, size = 20, color = colors.navy }: { name: IconName; size?: number; color?: string }) {
  return <Feather name={name} size={size} color={color} />;
}

export function Sparkle({ size = 22, color = "#FFFFFF" }: { size?: number; color?: string }) {
  return <Ionicons name="sparkles" size={size} color={color} />;
}

const tap = () => {
  if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
};

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "dark" | "ghost";
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  style?: StyleProp<ViewStyle>;
  size?: "lg" | "md";
};

export function Button({ label, onPress, variant = "primary", disabled, loading, icon, iconRight, style, size = "lg" }: ButtonProps) {
  const bg = { primary: colors.cta, secondary: colors.card, dark: colors.navy, ghost: "transparent" }[variant];
  const fg = variant === "primary" || variant === "dark" ? "#FFFFFF" : colors.navy;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, height: size === "lg" ? 54 : 44, opacity: off ? 0.45 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.line },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Icon name={icon} size={18} color={fg} />}
          <Txt w={700} size={size === "lg" ? 16 : 15} color={fg} style={{ letterSpacing: -0.2 }}>{label}</Txt>
          {iconRight && <Icon name={iconRight} size={18} color={fg} />}
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, round, style }: { name: IconName; onPress?: () => void; label: string; round?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [styles.iconButton, round && { borderRadius: 22 }, { opacity: pressed ? 0.7 : 1 }, style]}
    >
      <Icon name={name} size={19} />
    </Pressable>
  );
}

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  if (!onPress) return <View style={[styles.card, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }, style]}>
      {children}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      hitSlop={4}
      onPress={() => { tap(); onPress?.(); }}
      style={[styles.chip, selected && { backgroundColor: colors.navy, borderColor: colors.navy }]}
    >
      {icon && <Icon name={icon} size={15} color={selected ? "#FFFFFF" : colors.muted} />}
      <Txt size={14} w={selected ? 700 : 600} color={selected ? "#FFFFFF" : colors.navy}>{label}</Txt>
    </Pressable>
  );
}

export function Header({ title, right, onBack }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <IconButton name="chevron-left" label="Geri" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))} />
      <Txt size={16} w={700} lines={1} style={{ flex: 1, textAlign: "center", marginHorizontal: 8, letterSpacing: -0.2 }}>{title ?? ""}</Txt>
      <View style={{ width: 44, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

/** Ekranın altına sabitlenen işlem alanı (güvenli alan payıyla). */
export function BottomBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>{children}</View>;
}

export function Loading({ label = "Yükleniyor…" }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.muted} size="large" />
      <Txt color={colors.muted} style={{ marginTop: 12 }}>{label}</Txt>
    </View>
  );
}

export function Message({ icon = "info", title, text, action, onAction }: { icon?: IconName; title: string; text?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.center}>
      <View style={styles.messageIcon}><Icon name={icon} size={24} color={colors.navy} /></View>
      <Txt size={18} w={800} center>{title}</Txt>
      {text ? <Txt color={colors.muted} center style={{ marginTop: 6, maxWidth: 300 }}>{text}</Txt> : null}
      {action && onAction ? <Button label={action} onPress={onAction} size="md" style={{ marginTop: 18, paddingHorizontal: 24 }} /> : null}
    </View>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "success" | "error"; children: ReactNode }) {
  const map = {
    info: { bg: colors.lineSoft, fg: colors.navy2, icon: "info" as IconName, ic: colors.muted },
    success: { bg: colors.mint, fg: colors.greenDark, icon: "shield" as IconName, ic: colors.green },
    error: { bg: colors.dangerBg, fg: colors.danger, icon: "alert-circle" as IconName, ic: colors.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: map.bg }]} accessibilityLiveRegion={tone === "error" ? "assertive" : "polite"}>
      <Icon name={map.icon} size={18} color={map.ic} />
      <Txt size={14} color={map.fg} style={{ flex: 1 }}>{children}</Txt>
    </View>
  );
}

export function Stepper({ value, min = 0, max = 20, onChange, label }: { value: number; min?: number; max?: number; onChange: (v: number) => void; label: string }) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} azalt`} hitSlop={6} disabled={value <= min} onPress={() => { tap(); onChange(value - 1); }} style={[styles.stepBtn, { backgroundColor: "#FFFFFF", opacity: value <= min ? 0.4 : 1 }]}>
        <Icon name="minus" size={16} />
      </Pressable>
      <Txt w={800} size={16} tabular style={{ minWidth: 24, textAlign: "center" }}>{value}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} artır`} hitSlop={6} disabled={value >= max} onPress={() => { tap(); onChange(value + 1); }} style={[styles.stepBtn, { backgroundColor: colors.navy, opacity: value >= max ? 0.4 : 1 }]}>
        <Icon name="plus" size={16} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

export function StepBar({ step }: { step: 0 | 1 | 2 }) {
  const items = ["Hizmet", "Saat", "Ödeme"];
  return (
    <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 20, marginBottom: 6 }} accessibilityLabel={`Adım ${step + 1} / 3: ${items[step]}`}>
      {items.map((label, i) => (
        <View key={label} style={{ flex: 1, gap: 5 }}>
          <View style={{ height: 3, borderRadius: 2, backgroundColor: i <= step ? colors.navy : colors.line }} />
          <Txt size={11} w={i === step ? 700 : 600} color={i === step ? colors.navy : colors.muted}>{label}</Txt>
        </View>
      ))}
    </View>
  );
}

export function Row({ children, gap = 10, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

/** Bölüm başlığı: sol başlık, sağda isteğe bağlı bağlantı. */
export function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
      <Txt size={20} w={800} style={{ letterSpacing: -0.5 }}>{title}</Txt>
      {action && onAction ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={10}>
          <Txt size={14} w={600} color={colors.muted}>{action}</Txt>
        </Pressable>
      ) : null}
    </Row>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.lineSoft }} />;
}

const styles = StyleSheet.create({
  button: { borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 },
  iconButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, alignItems: "center", justifyContent: "center", boxShadow: shadow.card },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 16, boxShadow: shadow.card },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, flexDirection: "row", alignItems: "center", gap: 6 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  bottomBar: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, paddingHorizontal: 20, paddingTop: 12, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  messageIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  notice: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 16, alignItems: "flex-start" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 4, padding: 3, borderRadius: 14, backgroundColor: colors.lineSoft },
  stepBtn: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
