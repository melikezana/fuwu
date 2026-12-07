import Constants from "expo-constants";
import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import MapView, { Marker, Polyline, type MapMarker } from "react-native-maps";
import { MapSchematic } from "@/components/MapSchematic";
import { Icon, Row, Txt } from "@/components/ui";
import type { Position } from "@/lib/contact";
import { stageText, type TrackStage } from "@/lib/track";
import { colors, shadow } from "@/theme";

// İki taraflı canlı takip (Martı TAG mantığı): usta ve sen aynı haritada; usta akıcı biçimde ilerler,
// aradaki yol kesikli çizgiyle görünür, üstte aşama ve tahmini varış. Müşterinin koordinatı ustaya gösterilmez.
type Props = { provider: Position; home: Position | null; stage: TrackStage | null; distance: number | null };

// Android'de Google Haritalar anahtarı derlemeye eklenmediyse harita açılırken uygulama kapanabilir:
// anahtar yoksa (app.config.ts → extra.androidMaps) sade konum şeması gösterilir. iOS Apple Haritalar'ı kullanır.
const nativeMapReady = Platform.OS !== "android" || Constants.expoConfig?.extra?.androidMaps === true;

export function MapCard(props: Props) {
  return nativeMapReady ? <LiveMap {...props} /> : <MapSchematic {...props} />;
}

function LiveMap({ provider, home, stage, distance }: Props) {
  const map = useRef<MapView>(null);
  const marker = useRef<MapMarker>(null);
  // Marker ilk konumda kurulur, sonraki konumlara kayarak gider (sıçramaz).
  const [start] = useState(() => ({ latitude: provider.lat, longitude: provider.lng }));
  const fitted = useRef<string | null>(null);

  useEffect(() => {
    marker.current?.animateMarkerToCoordinate({ latitude: provider.lat, longitude: provider.lng }, 900);
    // Harita yalnızca ilk açılışta ve aşama değişince yeniden kadrajlanır; her güncellemede zıplamaz.
    const key = `${stage}:${home ? 1 : 0}`;
    if (fitted.current === key) return;
    fitted.current = key;
    const points = [provider, ...(home ? [home] : [])].map((p) => ({ latitude: p.lat, longitude: p.lng }));
    map.current?.fitToCoordinates(points, { edgePadding: { top: 90, right: 60, bottom: 60, left: 60 }, animated: true });
  }, [provider, home, stage]);

  return (
    <View style={{ height: 260, borderRadius: 22, overflow: "hidden", backgroundColor: colors.lineSoft }}>
      <MapView ref={map} style={{ flex: 1 }} initialRegion={{ latitude: provider.lat, longitude: provider.lng, latitudeDelta: 0.03, longitudeDelta: 0.03 }}
        showsUserLocation={false} toolbarEnabled={false} rotateEnabled={false} pitchEnabled={false} accessibilityLabel={stage && distance != null ? stageText(stage, distance) : "Ustanın canlı konumu"}>
        {home ? (
          <Polyline coordinates={[{ latitude: provider.lat, longitude: provider.lng }, { latitude: home.lat, longitude: home.lng }]} strokeColor={colors.navy} strokeWidth={3} lineDashPattern={[8, 8]} />
        ) : null}
        <Marker ref={marker} coordinate={start} title="Ustan" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.navy, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
            <Icon name="tool" size={17} color="#FFFFFF" />
          </View>
        </Marker>
        {home ? (
          <Marker coordinate={{ latitude: home.lat, longitude: home.lng }} title="Sen" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={{ paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: colors.cta, borderWidth: 3, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" }}>
              <Txt size={12} w={800} color="#FFFFFF">Sen</Txt>
            </View>
          </Marker>
        ) : null}
      </MapView>
      {stage && distance != null ? (
        <Row gap={8} style={{ position: "absolute", top: 12, left: 12, right: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: stage === "door" ? colors.green : colors.navy, boxShadow: shadow.raised }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stage === "door" ? "#FFFFFF" : colors.orange }} />
          <Txt size={14} w={700} color="#FFFFFF" style={{ flex: 1 }} lines={1}>{stageText(stage, distance)}</Txt>
          <Txt size={12} color={colors.onNavyMuted}>canlı</Txt>
        </Row>
      ) : null}
    </View>
  );
}
