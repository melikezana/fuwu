import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomBar, Button, Header, Icon, Row, Txt, type IconName } from "@/components/ui";
import { duration, money } from "@/lib/format";
import { slotLabel } from "@/lib/match";
import { demoProfile, fetchProviderProfile, type ProviderProfile, type ProviderReview } from "@/lib/provider";
import { useBooking } from "@/store/booking";
import { useCatalog } from "@/store/catalog";
import { colors, shadow } from "@/theme";

// Usta profili: Fuwi'nin önerdiği ustanın kim olduğu, doğrulamaları, hizmetleri ve gerçek yorumları.
// Fuwi kartından gelindiyse önerilen saat altta hazır: "Onayla" doğrudan ödemeye geçer.

type Params = { id: string; offer?: string; slot?: string; end?: string; district?: string };

export default function ProviderScreen() {
  const router = useRouter();
  const { id, offer, slot, end, district } = useLocalSearchParams<Params>();
  const catalog = useCatalog((s) => s.catalog);
  const booking = useBooking();
  const [remote, setRemote] = useState<{ profile: ProviderProfile | null; reviews: ProviderReview[] } | null>(null);
  const demo = Boolean(catalog?.demo);

  useEffect(() => {
    if (demo) return;
    let alive = true;
    fetchProviderProfile(id).then((d) => { if (alive) setRemote(d); }).catch(() => { if (alive) setRemote({ profile: null, reviews: [] }); });
    return () => { alive = false; };
  }, [id, demo]);

  const offers = catalog?.offers.filter((o) => o.provider_id === id) ?? [];
  const first = offers[0];
  // Demo modunda örnek profil cihazda hazırlanır (yorum uydurulmaz).
  const data = demo ? { profile: demoProfile(id, first?.provider_name ?? "Örnek Usta"), reviews: [] as ProviderReview[] } : remote;
  const profile = data?.profile;
  const name = profile?.name ?? first?.provider_name ?? "Usta";
  const photo = profile?.photo ?? first?.profile_image_url ?? null;
  const subtitle = [profile?.category, profile?.district].filter(Boolean).join(" · ");
  const badges: { icon: IconName; label: string }[] = [
    ...(profile?.identityVerified ? [{ icon: "user-check" as const, label: "Kimliği doğrulandı" }] : []),
    ...(profile?.phoneVerified ? [{ icon: "phone" as const, label: "Telefonu doğrulandı" }] : []),
    ...(profile?.verified ? [{ icon: "shield" as const, label: "FUWU onaylı" }] : []),
    ...(profile?.experienceYears ? [{ icon: "award" as const, label: `${profile.experienceYears} yıl deneyim` }] : []),
  ];
  const chosen = offers.find((o) => o.id === offer);
  const ready = Boolean(chosen && slot && end && district);

  function book(offerId: string, serviceId: string, withSlot: boolean) {
    booking.start(serviceId, offerId);
    booking.setOffering(offerId);
    if (district) booking.setDistrict(district);
    if (withSlot && slot && end) { booking.setSlot({ starts_at: slot, ends_at: end }); router.push("/odeme"); return; }
    router.push("/randevu");
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Header title="Usta profili" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 22, paddingBottom: 32 }}>
        <View style={{ backgroundColor: colors.navy, borderRadius: 28, padding: 22, gap: 16, boxShadow: shadow.raised }}>
          <Row gap={16}>
            {photo ? <Image source={{ uri: photo }} style={{ width: 84, height: 84, borderRadius: 42 }} contentFit="cover" accessibilityIgnoresInvertColors />
              : <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.orange, alignItems: "center", justifyContent: "center" }}><Txt size={28} w={800} color={colors.navy}>{initials(name)}</Txt></View>}
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={24} w={800} color="#FFFFFF" style={{ letterSpacing: -0.5 }}>{name}</Txt>
              {subtitle ? <Txt size={14} color={colors.onNavyMuted}>{subtitle}</Txt> : null}
              <Txt size={14} w={700} color={colors.orange}>
                {profile?.rating ? `★ ${profile.rating.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} · ${profile.reviewCount} değerlendirme` : "Yeni usta"}
              </Txt>
            </View>
          </Row>
          {badges.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {badges.map((b) => (
                <Row key={b.label} gap={6} style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 999, backgroundColor: colors.navy2 }}>
                  <Icon name={b.icon} size={14} color="#FFFFFF" /><Txt size={13} w={600} color="#FFFFFF">{b.label}</Txt>
                </Row>
              ))}
            </View>
          ) : null}
          {profile?.responseMinutes ? <Txt size={13} color={colors.onNavyMuted}>Genelde {profile.responseMinutes} dakikada yanıt verir</Txt> : null}
        </View>

        {demo ? <Txt size={13} color={colors.muted}>Demo modu: bu örnek bir usta profilidir. Gerçek ustalar bağlantı kurulunca görünür.</Txt> : null}
        {!data && !demo ? <ActivityIndicator color={colors.muted} /> : null}

        {profile?.description ? (
          <View style={{ gap: 8 }}>
            <Txt size={18} w={800}>Hakkında</Txt>
            <Txt size={15} color={colors.navy2} style={{ lineHeight: 22 }}>{profile.description}</Txt>
          </View>
        ) : null}

        {offers.length ? (
          <View style={{ gap: 10 }}>
            <Txt size={18} w={800}>Hizmetleri</Txt>
            {offers.map((o) => {
              const service = catalog?.services.find((s) => s.id === o.service_id);
              return (
                <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={`${service?.name ?? "Hizmet"}, ${money(o.customer_price_minor)}, randevu al`} onPress={() => service && book(o.id, service.id, false)}
                  style={{ minHeight: 64, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: o.id === offer ? colors.orange : colors.line, flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt w={700}>{service?.name ?? "Hizmet"}{o.variant_name ? ` · ${o.variant_name}` : ""}</Txt>
                    <Txt size={13} color={colors.muted}>{duration(o.duration_minutes)}</Txt>
                  </View>
                  <Txt w={800}>{money(o.customer_price_minor)}</Txt>
                  <Icon name="chevron-right" size={18} color={colors.muted} />
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Txt size={18} w={800}>Değerlendirmeler</Txt>
          {data?.reviews.length ? data.reviews.map((r) => (
            <View key={r.id} style={{ padding: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, gap: 6 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <View accessible accessibilityLabel={`5 üzerinden ${r.rating} yıldız`}><Txt w={800} color={colors.orangeText}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</Txt></View>
                <Txt size={12} color={colors.muted}>{new Date(r.createdAt).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", year: "numeric" })}</Txt>
              </Row>
              {r.comment ? <Txt size={14} style={{ lineHeight: 20 }}>{r.comment}</Txt> : null}
            </View>
          )) : <Txt size={14} color={colors.muted}>Henüz değerlendirme yok. Yorumlar yalnızca FUWU&apos;da tamamlanan işlerden gelir.</Txt>}
        </View>
      </ScrollView>

      {ready && chosen ? (
        <BottomBar>
          <Button label={`Onayla · ${slotLabel(slot!)}`} onPress={() => book(chosen.id, chosen.service_id, true)} />
        </BottomBar>
      ) : null}
    </SafeAreaView>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toLocaleUpperCase("tr")).join("");
}
