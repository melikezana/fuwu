import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import { readVoiceLevel } from "@/lib/voiceLevel";
import { colors } from "@/theme";

export type FuwiDotState = "idle" | "listening" | "thinking" | "speaking";

/**
 * Fuwi'nin tek görünümü: turuncu bir nokta (ChatGPT'deki ses noktası gibi).
 * Dururken nefes alır; dinlerken sesinle büyür; düşünürken atar; konuşurken sesiyle titreşir.
 * "Hareketi azalt" açıksa durağandır.
 */
export function FuwiDot({ state, size = 148, halo = size >= 80 }: { state: FuwiDotState; size?: number; halo?: boolean }) {
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(1));
  const [level] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let alive = true;
    let frame = 0;
    let loop: Animated.CompositeAnimation | null = null;
    scale.setValue(1); opacity.setValue(1); level.setValue(0);
    const step = (to: number, duration: number) => Animated.timing(scale, { toValue: to, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: false });
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!alive || reduce) return;
      if (state === "idle") { loop = Animated.loop(Animated.sequence([step(1.03, 1800), step(0.96, 1800)])); loop.start(); return; }
      if (state === "thinking") {
        loop = Animated.loop(Animated.parallel([
          Animated.sequence([step(1, 550), step(0.72, 550)]),
          Animated.sequence([Animated.timing(opacity, { toValue: 1, duration: 550, useNativeDriver: false }), Animated.timing(opacity, { toValue: 0.75, duration: 550, useNativeDriver: false })]),
        ]));
        loop.start();
        return;
      }
      // Dinlerken ve konuşurken her karede seviye okunur (konuşma sesine erişilemez; sözcük vuruşlarının altına yumuşak dalga).
      let smooth = 0;
      const tick = () => {
        const now = Date.now();
        const base = state === "speaking" ? 0.16 + 0.1 * Math.sin(now / 150) + 0.06 * Math.sin(now / 83) : 0.03 + 0.03 * Math.sin(now / 480);
        const goal = Math.min(1, Math.max(0, base + readVoiceLevel(now)));
        smooth += (goal - smooth) * (goal > smooth ? 0.35 : 0.12);
        scale.setValue(state === "listening" && halo ? 0.9 + smooth * 0.4 : 1 + smooth * 0.3);
        level.setValue(smooth);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    return () => { alive = false; loop?.stop(); cancelAnimationFrame(frame); };
  }, [state, halo, scale, opacity, level]);

  return (
    <View pointerEvents="none" style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {halo ? (
        <Animated.View style={{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: colors.orange, opacity: 0.12,
          transform: [{ scale: level.interpolate({ inputRange: [0, 1], outputRange: [1.14, 1.55] }) }] }} />
      ) : null}
      <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.orange, opacity, transform: [{ scale }],
        boxShadow: halo ? "0px 16px 32px rgba(255, 101, 0, 0.22)" : undefined }} />
    </View>
  );
}
