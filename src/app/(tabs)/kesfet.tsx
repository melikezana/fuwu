import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View, type ScrollViewInstance, type TextInputInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CategoryTile, ServiceRow } from "@/components/brand";
import { Button, Chip, Icon, Loading, Message, Row, Txt } from "@/components/ui";
import { readPref, writePref } from "@/lib/prefs";
import { shortestDuration, startingPrice } from "@/lib/catalog";
import { matchProblem, smartSearch } from "@/lib/search";
import { useVoice } from "@/lib/voice";
import { VoiceButton } from "@/components/VoiceButton";
import { useCatalog } from "@/store/catalog";
import { colors, fonts, shadow } from "@/theme";

export default function Explore() {
  const router = useRouter();
  const { focus, voice: voiceParam } = useLocalSearchParams<{ focus?: string; voice?: string }>();
  const { catalog, status, load } = useCatalog();
  const [q, setQ] = useState("");
  const results = useMemo(() => (catalog ? smartSearch(catalog, q) : []), [catalog, q]);
  const hint = useMemo(() => (q.trim().length >= 3 ? matchProblem(q)[0] ?? null : null), [q]);
  const input = useRef<TextInputInstance>(null);
  const scroller = useRef<ScrollViewInstance>(null);
  // Alt menüden Keşfet'e dokununca her zaman Keşfet'in ana görünümü açılır (eski arama temizlenir, en üste kaydırılır).
  const navigation = useNavigation();
  useEffect(() => navigation.addListener("tabPress" as never, () => {
    setQ("");
    input.current?.blur();
    scroller.current?.scrollTo({ y: 0, animated: true });
  }), [navigation]);
  const voice = useVoice((text) => setQ(text));
  // Ana sayfadaki arama kutusu ve mikrofon buraya yönlendirir; sekme açık kalsa da her gelişte uygulanır.
  useFocusEffect(useCallback(() => {
    if (focus === "1") { setTimeout(() => input.current?.focus(), 250); router.setParams({ focus: undefined }); }
    if (voiceParam === "1") { void voice.start(); router.setParams({ voice: undefined }); }
  }, [focus, voiceParam])); // eslint-disable-line react-hooks/exhaustive-deps
  const [recent, setRecent] = useState<string[]>(() => readPref<string[]>("recentSearches", []));
  const remember = (term: string) => {
    const t = term.trim();
    if (t.length < 2) return;
    const next = [t, ...recent.filter((r) => r.toLocaleLowerCase("tr-TR") !== t.toLocaleLowerCase("tr-TR"))].slice(0, 6);
    setRecent(next);
    writePref("recentSearches", next);
  };
  const open = (id: string) => { remember(q); router.push({ pathname: "/hizmet/[id]", params: { id } }); };

  if (!catalog) {
    return <SafeAreaView style={{ flex: 1 }}>{status === "error" ? <Message icon="wifi-off" title="Hizmetler yüklenemedi" action="Tekrar dene" onAction={() => load(true)} /> : <Loading />}</SafeAreaView>;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 14 }}>
        <Txt size={30} w={800} style={{ letterSpacing: -1 }}>Keşfet</Txt>
        <View style={{ height: 52, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 10 }}>
          <Icon name="search" size={19} color={colors.navy} />
          <TextInput
            ref={input}
            value={q}
            onChangeText={setQ}
            placeholder="Hizmet ya da sorun ara"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Hizmet ya da sorun ara"
            returnKeyType="search"
            onSubmitEditing={() => remember(q)}
            style={{ flex: 1, fontFamily: fonts[400], fontSize: 15, color: colors.navy }}
          />
          {q ? <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" hitSlop={10} onPress={() => setQ("")}><Icon name="x-circle" size={18} color={colors.muted} /></Pressable> : null}
          <VoiceButton voice={voice} size={36} label="Sesle ara" />
        </View>
        {voice.listening ? <Txt size={13} w={600} color={colors.orangeText}>Dinliyorum… sorununu söyle, ör. “mutfakta su kaçağı var”.</Txt> : null}
        {voice.transcribing ? <Txt size={13} w={600} color={colors.muted}>Sesin yazıya çevriliyor…</Txt> : null}
        {voice.error ? <Txt size={13} color={colors.muted}>{voice.error}</Txt> : null}
      </View>
      <ScrollView ref={scroller} contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 36 }} keyboardShouldPersistTaps="handled">
        {q.trim() ? (
          results.length ? (
            <>
              {hint ? (
                <Row gap={10} style={{ padding: 14, borderRadius: 16, backgroundColor: colors.peach, alignItems: "flex-start" }}>
                  <Icon name="info" size={16} color={colors.orangeIcon} />
                  <Txt size={13} color={colors.navy} style={{ flex: 1 }}>{`İlk adım: ${hint.firstStep}`}</Txt>
                </Row>
              ) : null}
              <View style={{ borderRadius: 20, backgroundColor: colors.card, overflow: "hidden", boxShadow: shadow.card }}>
                {results.map((s, i) => (
                  <View key={s.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.lineSoft }}>
                    <ServiceRow name={s.name} description={s.description} priceMinor={startingPrice(catalog, s.id)} minutes={shortestDuration(catalog, s.id)} onPress={() => open(s.id)} />
                  </View>
                ))}
              </View>
              <Pressable accessibilityRole="button" onPress={() => { remember(q); router.push({ pathname: "/fuwi", params: { q: q.trim() } }); }}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.navy }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.navy2, alignItems: "center", justifyContent: "center" }}><Icon name="message-circle" size={16} color="#FFFFFF" /></View>
                <View style={{ flex: 1 }}>
                  <Txt size={14} w={700} color="#FFFFFF" lines={1}>{`Fuwi'ye sor: “${q.trim()}”`}</Txt>
                  <Txt size={12} color={colors.onNavyMuted}>Emin değilsen sorunu anlat, doğru hizmeti seçsin</Txt>
                </View>
                <Icon name="chevron-right" size={18} color={colors.onNavyMuted} />
              </Pressable>
            </>
          ) : (
            <View style={{ paddingVertical: 24, gap: 12, alignItems: "center" }}>
              <Txt w={700} center>“{q.trim()}” için hizmet bulunamadı</Txt>
              <Txt color={colors.muted} center>{"Sorunu Fuwi'ye anlat, doğru hizmeti bulsun."}</Txt>
              <Button label="Fuwi'ye sor" size="md" variant="secondary" onPress={() => router.push({ pathname: "/fuwi", params: { q: q.trim() } })} />
            </View>
          )
        ) : (
          <>
            {recent.length ? (
              <View style={{ gap: 10, marginBottom: 6 }}>
                <Row style={{ justifyContent: "space-between" }}>
                  <Txt size={16} w={700}>Son aramalar</Txt>
                  <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { setRecent([]); writePref("recentSearches", []); }}><Txt size={13} w={600} color={colors.muted}>Temizle</Txt></Pressable>
                </Row>
                <Row gap={8} style={{ flexWrap: "wrap" }}>{recent.map((r) => <Chip key={r} label={r} icon="clock" onPress={() => setQ(r)} />)}</Row>
              </View>
            ) : null}
            {catalog.offers.length ? (
              <View style={{ gap: 10, marginBottom: 6 }}>
                <Txt size={16} w={700}>Popüler aramalar</Txt>
                <Row gap={8} style={{ flexWrap: "wrap" }}>
                  {catalog.services.filter((sv) => catalog.offers.some((o) => o.service_id === sv.id)).slice(0, 8).map((sv) => (
                    <Chip key={sv.id} label={sv.name} icon="arrow-up-right" onPress={() => router.push({ pathname: "/hizmet/[id]", params: { id: sv.id } })} />
                  ))}
                </Row>
              </View>
            ) : null}
            <Txt size={20} w={800} style={{ marginTop: 6, marginBottom: 4, letterSpacing: -0.5 }}>Tüm hizmetler</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
              {catalog.categories.map((c) => <CategoryTile key={c.id} category={c} />)}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
