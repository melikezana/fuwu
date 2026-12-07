import { View } from "react-native";
import { Row, Txt, Icon } from "@/components/ui";
import type { Position } from "@/lib/contact";
import { stageText, type TrackStage } from "@/lib/track";
import { colors } from "@/theme";

// Yerel harita yoksa (web önizlemesi; Google Maps anahtarı tanımlanmamış Android sürümü): ustanın ve senin göreli konumunuz sade bir şemayla, aşama ve varış süresiyle gösterilir.
export function MapSchematic({ provider, home, stage, distance }: { provider: Position; home: Position | null; stage: TrackStage | null; distance: number | null }) {
  const dx = home ? Math.max(-1, Math.min(1, (provider.lng - home.lng) * 60)) : 0.5;
  const dy = home ? Math.max(-1, Math.min(1, (provider.lat - home.lat) * 60)) : -0.5;
  return (
    <View accessibilityLabel={stage && distance != null ? stageText(stage, distance) : "Ustanın konumu"} style={{ height: 240, borderRadius: 22, overflow: "hidden", backgroundColor: "#E9EEF2", backgroundImage: "linear-gradient(0deg, rgba(24,32,51,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(24,32,51,0.05) 1px, transparent 1px)", backgroundSize: "28px 28px" } as object}>
      <View style={{ position: "absolute", left: "50%", top: "55%", marginLeft: -20, marginTop: -15, paddingHorizontal: 8, height: 30, borderRadius: 15, backgroundColor: colors.cta, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
        <Txt size={12} w={800} color="#FFFFFF">Sen</Txt>
      </View>
      <View style={{ position: "absolute", left: `${50 + dx * 38}%`, top: `${55 - dy * 30}%`, marginLeft: -21, marginTop: -21, width: 42, height: 42, borderRadius: 21, backgroundColor: colors.navy, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", transitionProperty: "left, top", transitionDuration: "900ms" } as object}>
        <Icon name="tool" size={17} color="#FFFFFF" />
      </View>
      {stage && distance != null ? (
        <Row gap={8} style={{ position: "absolute", top: 12, left: 12, right: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: stage === "door" ? colors.green : colors.navy }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stage === "door" ? "#FFFFFF" : colors.orange }} />
          <Txt size={14} w={700} color="#FFFFFF" style={{ flex: 1 }} lines={1}>{stageText(stage, distance)}</Txt>
          <Txt size={12} color={colors.onNavyMuted}>canlı</Txt>
        </Row>
      ) : null}
    </View>
  );
}
