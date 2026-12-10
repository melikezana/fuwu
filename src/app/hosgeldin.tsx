import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo } from "@/components/brand";
import { Button, Icon, Row, Txt } from "@/components/ui";
import { writePref } from "@/lib/prefs";
import { askLocationPermission } from "@/lib/presence";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/store/auth";
import { colors } from "@/theme";

type Slide = { photo?: number; title: string; text: string };
const slides: Slide[] = [
  { photo: require("../../assets/images/services/painting.webp"), title: "Hizmetini seç.", text: "Paket fiyatlar baştan belli. Teklif beklemek, pazarlık yok." },
  { photo: require("../../assets/images/services/electrical.webp"), title: "Saatini al.", text: "Ustanın takvimindeki boş saati seç; randevun anında kesinleşsin." },
  { photo: require("../../assets/images/services/cleaning.webp"), title: "Güvenle öde.", text: "Usta işe başlamadan ödeme isteyemez. Bir sorun olursa FUWU destek yanında." },
  { title: "Yan yana gelince\nkod belirir.", text: "İkinizin de konumu açıkken usta yanına geldiğinde kapı kodu kendiliğinden çıkar. İş bitişi de adreste onaylanır." },
];
const total = slides.length;
const fade = `linear-gradient(180deg, rgba(24, 32, 51, 0.6) 0%, rgba(24, 32, 51, 0) 26%, rgba(24, 32, 51, 0.15) 60%, ${colors.navy} 100%)`;

/** Web'de veya izin penceresi takılırsa akışı kilitlemesin diye en fazla 8 sn bekler. */
async function askWithTimeout() {
  try {
    await Promise.race([askLocationPermission(), new Promise((r) => setTimeout(r, 8000))]);
  } catch {
    // İzin verilmezse sipariş ekranında yeniden sorulur.
  }
}

/** Konum adımının görseli: iki taraf, aradaki mesafe ve beliren kod. */
function Radar({ size }: { size: number }) {
  const ring = (d: number, a: number) => (
    <View style={{ position: "absolute", width: d, height: d, borderRadius: d / 2, borderWidth: 1, borderColor: `rgba(255, 255, 255, ${a})` }} />
  );
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {ring(size, 0.06)}
      {ring(size * 0.72, 0.1)}
      {ring(size * 0.44, 0.16)}
      <View style={{ position: "absolute", width: size * 0.44, height: size * 0.44, borderRadius: size, backgroundColor: "rgba(255, 101, 0, 0.08)" }} />
      <Row gap={0} style={{ alignItems: "center" }}>
        <View style={{ alignItems: "center", gap: 8 }}>
          <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors.orange, borderWidth: 3, borderColor: "#FFFFFF" }} />
          <Txt size={12} w={700} color="#FFFFFF">Sen</Txt>
        </View>
        <View style={{ width: size * 0.22, marginHorizontal: 10, marginBottom: 24, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(255, 255, 255, 0.5)" }} />
        <View style={{ alignItems: "center", gap: 8 }}>
          <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: "#FFFFFF", borderWidth: 3, borderColor: colors.navyLine }} />
          <Txt size={12} w={700} color="#FFFFFF">Usta</Txt>
        </View>
      </Row>
      <View style={{ position: "absolute", top: size * 0.2, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(63, 211, 154, 0.16)", borderWidth: 1, borderColor: "rgba(63, 211, 154, 0.4)" }}>
        <Txt size={12} w={700} color="#7BE6BD">35 m · yan yanasınız</Txt>
      </View>
      <Row gap={10} style={{ position: "absolute", bottom: size * 0.12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: "rgba(255, 255, 255, 0.08)", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.14)" }}>
        <Icon name="lock" size={16} color="#FFFFFF" />
        <Txt size={14} w={700} color="#FFFFFF">Kapı kodu</Txt>
        <Txt size={16} w={800} color="#FFFFFF" style={{ letterSpacing: 4 }}>••••••</Txt>
      </Row>
    </View>
  );
}

export default function Welcome() {
  const router = useRouter();
  const session = useAuth((s) => s.session);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const [asking, setAsking] = useState(false);
  const last = index === total - 1;
  const mediaH = Math.round(height * 0.58);

  // Martı TAG gibi: tanıtımdan sonra numarayla hesap açılır (numara → SMS kodu → ad). "Şimdi değil" girişsiz devam eder.
  const needsAccount = Boolean(supabase) && !session;
  const finish = (skipLogin = false) => {
    writePref("onboarded", true);
    router.replace(needsAccount && !skipLogin ? "/giris?first=1" : "/");
  };
  // Usta adayı ilk girişte müşteri tanıtımını izlemek zorunda kalmaz: numarasıyla girip doğrudan başvuruya geçer.
  const asPro = () => {
    writePref("onboarded", true);
    writePref("role", "pro");
    router.replace(needsAccount ? "/giris?first=1" : "/usta-ol");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.navy }}>
      <StatusBar style="light" />
      <FlatList
        ref={list}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        scrollEventThrottle={64}
        renderItem={({ item, index: i }) => (
          <View style={{ width, flex: 1 }}>
            <View style={{ height: mediaH, alignItems: "center", justifyContent: "center" }}>
              {item.photo ? (
                <>
                  <Image source={item.photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
                  <View style={[StyleSheet.absoluteFill, { backgroundImage: fade }]} />
                </>
              ) : (
                <View style={{ paddingTop: insets.top + 40 }}><Radar size={Math.min(width - 48, 320)} /></View>
              )}
            </View>
            <View style={{ paddingHorizontal: 28, gap: 12, marginTop: -8 }}>
              <Txt size={12} w={700} color={colors.orange} style={{ letterSpacing: 1.6 }}>{`0${i + 1} / 0${total}`}</Txt>
              <Txt size={34} w={800} color="#FFFFFF" style={{ letterSpacing: -1.2, lineHeight: 38 }}>{item.title}</Txt>
              <Txt size={16} color={colors.onNavyMuted} style={{ lineHeight: 23, maxWidth: 360 }}>{item.text}</Txt>
            </View>
          </View>
        )}
      />

      <Row style={{ position: "absolute", top: insets.top + 10, left: 24, right: 16, justifyContent: "space-between" }}>
        <Logo light size={22} />
        {!last ? (
          <Pressable accessibilityRole="button" onPress={() => finish()} hitSlop={12} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "rgba(24, 32, 51, 0.45)" }}>
            <Txt size={14} w={600} color="#FFFFFF">Atla</Txt>
          </Pressable>
        ) : null}
      </Row>

      <View style={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 16) + 4, gap: 16 }}>
        <View style={{ flexDirection: "row", gap: 6 }} accessibilityLabel={`Sayfa ${index + 1} / ${total}`}>
          {slides.map((s, i) => <View key={s.title} style={{ width: i === index ? 24 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? "#FFFFFF" : "rgba(255, 255, 255, 0.28)" }} />)}
        </View>
        <Button
          label={last ? "Konumu aç ve başla" : "Devam"}
          icon={last ? "navigation" : undefined}
          iconRight={last ? undefined : "arrow-right"}
          loading={asking}
          onPress={async () => {
            if (!last) {
              list.current?.scrollToOffset({ offset: (index + 1) * width, animated: true });
              setIndex(index + 1);
              return;
            }
            setAsking(true);
            await askWithTimeout();
            setAsking(false);
            finish();
          }}
        />
        <Row style={{ justifyContent: "space-between", minHeight: 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Ustayım, iş almak istiyorum" onPress={asPro} hitSlop={10}>
            <Txt size={14} w={700} color="#FFFFFF">Ustayım, iş almak istiyorum</Txt>
          </Pressable>
          {last ? (
            <Pressable accessibilityRole="button" onPress={() => finish(true)} hitSlop={10}>
              <Txt size={14} w={600} color={colors.onNavyMuted}>Şimdi değil</Txt>
            </Pressable>
          ) : null}
        </Row>
      </View>
    </View>
  );
}
