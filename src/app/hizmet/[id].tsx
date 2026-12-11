import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Faq, TrustGrid } from "@/components/blocks";
import { shortName } from "@/components/brand";
import { BottomBar, Button, Card, Chip, Icon, IconButton, Loading, Message, Notice, Row, Stepper, Txt } from "@/components/ui";
import { categoryPhoto, sampleProviderPhoto } from "@/lib/art";
import { fetchPaymentOptions, fetchWeekSlots } from "@/lib/commerce";
import { demoSlots, demoWeek } from "@/lib/demo";
import { clock, dayLabel, duration, istanbulDay, money } from "@/lib/format";
import type { Offer } from "@/lib/types";
import { useBooking } from "@/store/booking";
import { useCatalog } from "@/store/catalog";
import { colors, photoShade, shadow } from "@/theme";

const lines = (text?: string | null) =>
  (text ?? "").split(/\n|;|•/).map((t) => t.replace(/^[-–\s]+/, "").trim()).filter(Boolean).slice(0, 6);

const slotLabel = (day: string, startsAt: string) => `${dayLabel(day).top} ${clock(startsAt)}`;

export default function ServiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const catalog = useCatalog((s) => s.catalog);
  const booking = useBooking();
  const service = catalog?.services.find((s) => s.id === id);
  const category = catalog?.categories.find((c) => c.id === service?.category_id);

  const allOffers = useMemo(() => (catalog ? catalog.offers.filter((o) => o.service_id === id) : []), [catalog, id]);
  const inDistrict = useMemo(
    () => (booking.districtId ? allOffers.filter((o) => !o.district_ids.length || o.district_ids.includes(booking.districtId!)) : allOffers),
    [allOffers, booking.districtId],
  );
  const offers = inDistrict.length ? inDistrict : allOffers;
  const variants = useMemo(() => [...new Map(offers.filter((o) => o.variant_id).map((o) => [o.variant_id!, o.variant_name ?? "Paket"])).entries()], [offers]);
  // Kart açıksa (şirket kurulunca) para güvencede bekler; şimdilik iş bitince nakit ya da IBAN ile ödenir.
  const [cardLive, setCardLive] = useState(false);
  useEffect(() => {
    let alive = true;
    fetchPaymentOptions().then((o) => { if (alive) setCardLive(o.card); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const [variantId, setVariantId] = useState<string | null>(null);
  const visible = offers.filter((o) => !variants.length || o.variant_id === (variantId ?? variants[0]?.[0]));
  const cheapest = [...visible].sort((a, b) => a.customer_price_minor - b.customer_price_minor)[0];
  const [offerId, setOfferId] = useState<string | null>(null);
  const offer: Offer | undefined = visible.find((o) => o.id === offerId) ?? cheapest;
  const addons = catalog ? catalog.addons.filter((a) => a.service_id === id).sort((a, b) => a.sort_order - b.sort_order) : [];

  useEffect(() => { if (id && booking.serviceId !== id) booking.start(id, null); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // "En erken müsait" (Urban Company kalıbı): ilçe seçiliyse ustanın ilk boş saati gösterilir.
  const earliestKey = offer ? `${offer.id}:${booking.districtId ?? ""}` : "";
  const [fetched, setFetched] = useState<{ key: string; label: string } | null>(null);
  const demoDay = catalog?.demo && offer ? demoWeek(istanbulDay()).find((d) => demoSlots(d, offer.duration_minutes).length) : undefined;
  const demoEarliest = demoDay && offer ? slotLabel(demoDay, demoSlots(demoDay, offer.duration_minutes)[0].starts_at) : null;
  useEffect(() => {
    if (!offer || !catalog || catalog.demo || !booking.districtId) return;
    let alive = true;
    const key = earliestKey;
    fetchWeekSlots(offer.id, booking.districtId, istanbulDay())
      .then((week) => { const d = week.find((w) => w.slots.length); if (alive && d) setFetched({ key, label: slotLabel(d.day, d.slots[0].starts_at) }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [earliestKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const earliest = catalog?.demo ? demoEarliest : fetched?.key === earliestKey ? fetched.label : null;

  if (!catalog) return <Loading />;
  if (!service) return <View style={{ flex: 1, paddingTop: insets.top }}><Message icon="search" title="Hizmet bulunamadı" action="Geri dön" onAction={() => router.back()} /></View>;

  const addonsMinor = addons.reduce((sum, a) => sum + (booking.addons[a.id] ?? 0) * a.price_minor, 0);
  // Tahmini toplam: müşteri payı ekstralara da aynı oranda uygulanır; kesin tutar ödeme adımında sunucudan gelir.
  const estimate = offer ? offer.customer_price_minor + Math.round((addonsMinor * offer.customer_price_minor) / offer.price_minor) : null;

  const proceed = () => {
    if (!offer) return;
    booking.start(service.id, offer.id);
    booking.setOffering(offer.id);
    router.push("/randevu");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={{ height: 300 + insets.top, backgroundColor: colors.navy }}>
          <Image source={service.image_url ? { uri: service.image_url } : categoryPhoto(category?.slug)} placeholder={categoryPhoto(category?.slug)} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityLabel={service.name} transition={200} />
          <View style={[StyleSheet.absoluteFill, { backgroundImage: photoShade }]} />
          <IconButton name="chevron-left" label="Geri" round onPress={() => router.back()} style={{ position: "absolute", top: insets.top + 8, left: 16 }} />
          <View style={{ position: "absolute", left: 20, right: 20, bottom: 20, gap: 6 }}>
            {category ? <Txt size={12} w={700} color={colors.onNavyMuted} style={{ letterSpacing: 1.4 }}>{shortName(category.name).toLocaleUpperCase("tr")}</Txt> : null}
            <Txt size={28} w={800} color="#FFFFFF" style={{ letterSpacing: -0.9, lineHeight: 32 }}>{service.name}</Txt>
          </View>
        </View>

        <View style={{ padding: 20, gap: 18 }}>
          <View style={{ gap: 10 }}>
            <Row gap={10}>
              {offer ? <Row gap={5}><Icon name="clock" size={14} color={colors.muted} /><Txt size={13} w={500} color={colors.muted}>{duration(offer.duration_minutes)}</Txt></Row> : null}
              {offer ? <Txt size={13} color={colors.line}>•</Txt> : null}
              <Txt size={13} w={500} color={colors.muted}>Sabit fiyat</Txt>
              {offer ? <Txt size={22} w={800} style={{ marginLeft: "auto", letterSpacing: -0.5 }}>{money(offer.customer_price_minor)}</Txt> : null}
            </Row>
            {earliest ? (
              <Row gap={6} style={{ alignSelf: "flex-start", paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: colors.mint }}>
                <Icon name="zap" size={14} color={colors.green} />
                <Txt size={13} w={700} color={colors.greenDark}>En erken: {earliest}</Txt>
              </Row>
            ) : null}
            {service.description ? <Txt color={colors.muted}>{service.description}</Txt> : null}
          </View>

          {lines(service.scope).length ? (
            <Card style={{ gap: 8 }}>
              <Txt w={800}>Neler dahil?</Txt>
              {lines(service.scope).map((l) => <Row key={l} gap={10} style={{ alignItems: "flex-start" }}><Icon name="check" size={17} color={colors.green} /><Txt size={14} style={{ flex: 1 }}>{l}</Txt></Row>)}
              {lines(service.exclusions).length ? <>
                <Txt w={800} style={{ marginTop: 6 }}>Dahil değil</Txt>
                {lines(service.exclusions).map((l) => <Row key={l} gap={10} style={{ alignItems: "flex-start" }}><Icon name="minus" size={17} color={colors.muted} /><Txt size={14} color={colors.muted} style={{ flex: 1 }}>{l}</Txt></Row>)}
              </> : null}
            </Card>
          ) : null}

          <TrustGrid />

          {!allOffers.length ? (
            <Notice>{"Bu hizmet için usta takvimleri açılıyor. Şimdilik kapsamı inceleyebilir, Fuwi'ye danışabilirsin."}</Notice>
          ) : null}
          {allOffers.length > 0 && booking.districtId && !inDistrict.length ? (
            <Notice>Seçtiğin ilçede bu hizmet için usta yok; diğer ilçelerdeki ustalar listeleniyor.</Notice>
          ) : null}

          {variants.length > 1 ? (
            <View style={{ gap: 10 }}>
              <Txt size={19} w={800} style={{ letterSpacing: -0.4 }}>Paket</Txt>
              <Row gap={8} style={{ flexWrap: "wrap" }}>
                {variants.map(([vid, name]) => <Chip key={vid} label={name} selected={(variantId ?? variants[0][0]) === vid} onPress={() => { setVariantId(vid); setOfferId(null); }} />)}
              </Row>
            </View>
          ) : null}

          {visible.length > 1 ? (
            <View style={{ gap: 10 }}>
              <Txt size={19} w={800} style={{ letterSpacing: -0.4 }}>Usta</Txt>
              {[...visible].sort((a, b) => a.customer_price_minor - b.customer_price_minor).map((o) => {
                const selected = o.id === offer?.id;
                return (
                  <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setOfferId(o.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: colors.card, borderWidth: 2, borderColor: selected ? colors.navy : "transparent", boxShadow: shadow.card }}>
                    <Image source={o.profile_image_url ? { uri: o.profile_image_url } : sampleProviderPhoto} style={{ width: 44, height: 44, borderRadius: 22 }} contentFit="cover" />
                    <View style={{ flex: 1 }}>
                      <Txt w={700}>{o.provider_name}</Txt>
                      <Txt size={13} color={colors.muted}>{duration(o.duration_minutes)}</Txt>
                    </View>
                    <Txt w={800}>{money(o.customer_price_minor)}</Txt>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {addons.length && offer ? (
            <View style={{ gap: 10 }}>
              <Txt size={19} w={800} style={{ letterSpacing: -0.4 }}>Ekstralar</Txt>
              {addons.map((a) => {
                const qty = booking.addons[a.id] ?? 0;
                if (a.max_quantity > 1) {
                  return (
                    <Card key={a.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16 }}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Txt w={700}>{a.name}</Txt>
                        {a.description ? <Txt size={13} color={colors.muted}>{a.description}</Txt> : null}
                        <Txt size={13} w={700}>{`+${money(a.price_minor)} / adet`}</Txt>
                      </View>
                      <Stepper label={a.name} value={qty} max={a.max_quantity} onChange={(v) => booking.setAddon(a.id, v)} />
                    </Card>
                  );
                }
                return (
                  <Pressable key={a.id} accessibilityRole="checkbox" accessibilityState={{ checked: qty > 0 }} onPress={() => booking.setAddon(a.id, qty ? 0 : 1)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, paddingLeft: 16, borderRadius: 18, backgroundColor: colors.card, boxShadow: shadow.card }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt w={700}>{a.name}</Txt>
                      {a.description ? <Txt size={13} color={colors.muted}>{a.description}</Txt> : null}
                    </View>
                    <Txt size={14} w={700}>+{money(a.price_minor)}</Txt>
                    <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: qty ? colors.navy : "transparent", borderWidth: qty ? 0 : 1.5, borderColor: "#C9C2B8" }}>
                      {qty ? <Icon name="check" size={16} color="#FFFFFF" /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={{ gap: 10 }}>
            <Txt size={19} w={800} style={{ letterSpacing: -0.4 }}>Sık sorulanlar</Txt>
            <Faq items={[
              { q: "Fiyata neler dahil?", a: service.exclusions?.trim() ? `Paket kapsamı yukarıda. Dahil olmayanlar: ${service.exclusions.trim()}` : "Paket kapsamı yukarıda yazıyor. Kapsam dışı bir iş çıkarsa usta önce ek iş önerisi gönderir; onaylamazsan ek ücret alınmaz." },
              { q: "Ödeme ne zaman ustaya geçer?", a: cardLive ? "Kartla ödediğin tutar güvencede tutulur; iş bitip sen onaylayınca ustaya geçer." : "İş bittikten sonra: ustana nakit verirsin ya da IBAN'ına gönderirsin. Ustanın IBAN'ı iş başlayınca sipariş sayfanda görünür. İş bitmeden ödeme yapma." },
              { q: "Siparişi iptal edebilir miyim?", a: "Hizmete başlanana kadar sipariş sayfandan ücretsiz iptal edebilirsin (14 gün cayma hakkı)." },
              { q: "Usta gelmezse ya da gecikirse?", a: "Sipariş sayfandan bildirirsin ve ücretsiz iptal edebilirsin." },
              { q: "Gelen kişinin ustam olduğunu nasıl anlarım?", a: "Sipariş sayfandaki ad ve fotoğrafla karşılaştırırsın; hizmet senin vereceğin 6 haneli kapı koduyla başlar." },
            ]} />
          </View>
        </View>
      </ScrollView>

      {offer ? (
        <BottomBar>
          <Row gap={14}>
            <View>
              <Txt size={12} color={colors.muted}>Toplam</Txt>
              <Txt size={20} w={800}>{money(estimate)}</Txt>
            </View>
            <Button label="Saat seç" iconRight="chevron-right" onPress={proceed} style={{ flex: 1 }} />
          </Row>
        </BottomBar>
      ) : null}
    </View>
  );
}
