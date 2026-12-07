import { useEffect, useState } from "react";
import { ActivityIndicator, Animated, Easing, Platform, Pressable, View } from "react-native";
import { Icon } from "@/components/ui";
import type { Voice } from "@/lib/voice";
import { colors } from "@/theme";

/** Mikrofon düğmesi: dinlerken turuncu ve nabız gibi atar, yazıya çevirirken döner. */
export function VoiceButton({ voice, size = 46, label = "Sesle anlat" }: { voice: Voice; size?: number; label?: string }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!voice.listening) { pulse.stopAnimation(); pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== "web" }));
    loop.start();
    return () => loop.stop();
  }, [voice.listening, pulse]);
  const active = voice.listening || voice.transcribing;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={voice.listening ? "Dinlemeyi bitir" : voice.transcribing ? "Yazıya çevriliyor" : label}
      accessibilityState={{ busy: voice.transcribing, selected: voice.listening }}
      disabled={voice.transcribing}
      hitSlop={6}
      onPress={() => (voice.listening ? voice.stop() : void voice.start())}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      {voice.listening ? (
        <Animated.View
          pointerEvents="none"
          style={{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: colors.orange, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }}
        />
      ) : null}
      <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: active ? colors.cta : colors.lineSoft }}>
        {voice.transcribing ? <ActivityIndicator color="#FFFFFF" /> : <Icon name={voice.listening ? "square" : "mic"} size={voice.listening ? 16 : 20} color={active ? "#FFFFFF" : colors.navy} />}
      </View>
    </Pressable>
  );
}
