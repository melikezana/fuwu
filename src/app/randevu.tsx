import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DistrictPicker } from "@/components/DistrictPicker";
import { BottomBar, Button, Card, Header, Icon, Loading, Message, Notice, Row, StepBar, Txt } from "@/components/ui";
import { errorText } from "@/lib/api";
import { fetchWeekSlots } from "@/lib/commerce";
import { demoSlots, demoWeek } from "@/lib/demo";
import { appointment, dayLabel, istanbulDay, slotRange } from "@/lib/format";
import type { Slot } from "@/lib/types";
import { useBooking } from "@/store/booking";
import { useCatalog } from "@/store/catalog";
import { colors, shadow } from "@/theme";

type Week = { day: string; slots: Slot[] }[];

export default function BookingSlot() {
  const router = useRouter();
  const catalog = useCatalog((s) => s.catalog);
  const { offeringId, districtId, slot, setDistrict, setSlot } = useBooking();
  const offer = catalog?.offers.find((o) => o.id === offeringId);
  const districts = useMemo(
    () => (catalog ? catalog.districts.filter((d) => !offer?.district_ids.length || offer.district_ids.includes(d.id)) : []),
    [catalog, offer],
  );
  const districtOk = Boolean(districtId && districts.some((d) => d.id === districtId));
  const [picker, setPicker] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  // Sonuç, seçime bağlı anahtarla tutulur; ilçe/usta değişince eski takvim gösterilmez.
  const key = offer && districtOk ? `${offer.id}:${districtId}:${retry}` : "";
  const [result, setResult] = useState<{ key: string; week?: Week; error?: string } | null>(null);

  useEffect(() => {
    if (!offer || !districtOk || !catalog) return;
    let alive = true;
    const k = key;
    const today = istanbulDay();
    const load = catalog.demo
      ? Promise.resolve(demoWeek(today).map((d) => ({ day: d, slots: demoSlots(d, offer.duration_minutes) })))
      : fetchWeekSlots(offer.id, districtId!, today);
    load
      .then((w) => alive && setResult({ key: k, week: w }))
      .catch((e) => alive && setResult({ key: k, error: errorText(e) }));
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const week = result?.key === key ? result.week ?? null : null;
  const error = result?.key === key ? result.error ?? "" : "";
  const activeDay = week?.some((w) => w.day === day) ? day : (week?.find((w) => w.slots.length)?.day ?? week?.[0]?.day ?? null);

  if (!catalog) return <Loading />;
  if (!offer) return <SafeAreaView style={{ flex: 1 }}><Header title="Randevu" /><Message title="Önce bir hizmet seç" action="Hizmetlere git" onAction={() => router.replace("/kesfet")} /></SafeAreaView>;

  const district = catalog.districts.find((d) => d.id === districtId);
  const slots = week?.find((w) => w.day === activeDay)?.slots ?? [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Header title="Randevu" />
      <StepBar step={1} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 170 }}>
        <Txt size={28} w={800} style={{ letterSpacing: -0.9 }}>Ne zaman gelsin?</Txt>

        <Card onPress={() => setPicker(true)} label="İlçe seç" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name="map-pin" size={17} color={colors.navy} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt size={12} color={colors.muted}>Hizmet ilçesi</Txt>
            <Txt w={700}>{districtOk && district ? district.name : "İlçe seç"}</Txt>
          </View>
          <Txt size={14} w={600} color={colors.muted}>{districtOk ? "Değiştir" : "Seç"}</Txt>
        </Card>

        {!districtOk ? (
          <Notice>Ustanın müsait saatlerini görmek için ilçeni seç.</Notice>
        ) : error ? (
          <View style={{ gap: 10 }}>
            <Notice tone="error">{error}</Notice>
            <Button label="Tekrar dene" variant="secondary" size="md" onPress={() => setRetry((r) => r + 1)} />
          </View>
        ) : !week ? (
          <View style={{ height: 160 }}><Loading label="Müsait saatler getiriliyor…" /></View>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8, gap: 8 }}>
              {week.map((w) => {
                const l = dayLabel(w.day);
                const selected = w.day === activeDay;
                const empty = !w.slots.length;
                return (
                  <Pressable key={w.day} accessibilityRole="button" accessibilityState={{ selected, disabled: empty }} accessibilityLabel={`${l.top} ${l.num} ${l.month}${empty ? ", dolu" : ""}`} onPress={() => setDay(w.day)}
                    style={{ width: 62, height: 78, borderRadius: 18, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: selected ? colors.navy : colors.card, boxShadow: selected ? undefined : shadow.card, opacity: empty && !selected ? 0.55 : 1 }}>
                    <Txt size={12} w={600} color={selected ? colors.onNavyMuted : colors.muted}>{l.top}</Txt>
                    <Txt size={22} w={800} color={selected ? "#FFFFFF" : colors.navy}>{l.num}</Txt>
                    <Txt size={11} w={600} color={selected ? colors.onNavyMuted : colors.muted}>{empty ? "Dolu" : l.month}</Txt>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Txt size={16} w={800}>Saat</Txt>
            {slots.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {slots.map((s) => {
                  const selected = slot?.starts_at === s.starts_at;
                  return (
                    <Pressable key={s.starts_at} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setSlot(s)}
                      style={{ width: "48%", flexGrow: 1, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: selected ? colors.navy : colors.card, boxShadow: selected ? undefined : shadow.card }}>
                      <Txt w={selected ? 700 : 600} color={selected ? "#FFFFFF" : colors.navy}>{slotRange(s)}</Txt>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Notice>Bu gün için uygun saat yok. Başka bir gün seçebilirsin.</Notice>
            )}
          </>
        )}
      </ScrollView>

      <BottomBar>
        {slot ? (
          <Row gap={8}><Icon name="calendar" size={18} color={colors.green} /><Txt size={14} w={600}>{appointment(slot.starts_at)}</Txt></Row>
        ) : null}
        <Button label="Ödemeye geç" iconRight="chevron-right" disabled={!slot || !districtOk} onPress={() => router.push("/odeme")} />
      </BottomBar>

      <DistrictPicker visible={picker} districts={districts} selectedId={districtId} onSelect={(d) => setDistrict(d.id)} onClose={() => setPicker(false)} />
    </SafeAreaView>
  );
}
