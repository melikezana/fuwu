import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NextSteps } from "@/components/blocks";
import { BottomBar, Button, Card, Chip, Divider, Header, Icon, Loading, Message, Notice, Row, StepBar, Txt } from "@/components/ui";
import { addAddress, listAddresses, type SavedAddress } from "@/lib/addresses";
import { api, ApiError, errorText } from "@/lib/api";
import { composeAddress } from "@/lib/address";
import { foldPlace, locate, useCustomerLocation } from "@/lib/location";
import { fetchLegal, fetchPaymentOptions, fetchQuote, placeOrder, startCardPayment, type LegalInfo, type PaymentMethod, type PaymentOptions } from "@/lib/commerce";
import { appointment, customerPrice, encodeBasket, money, uuid } from "@/lib/format";
import { startsWithinWithdrawalPeriod, WITHDRAWAL_DAYS } from "@/lib/legal/distance-contract";
import type { Quote } from "@/lib/types";
import { useAuth } from "@/store/auth";
import { useBooking } from "@/store/booking";
import { useCatalog } from "@/store/catalog";
import { useDemoOrders } from "@/store/demoOrders";
import { colors, fonts, shadow } from "@/theme";

/** Seçilebilir ödeme yöntemi kartı. */
function PayOption({ icon, title, text, selected, onPress }: { icon: "credit-card" | "dollar-sign" | "send"; title: string; text: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${title}. ${text}`} onPress={onPress}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 2, borderColor: selected ? colors.navy : colors.line }}>
        <View style={{ width: 40, height: 28, borderRadius: 6, backgroundColor: selected ? colors.navy : colors.line, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={17} color={selected ? "#FFFFFF" : colors.navy} /></View>
        <View style={{ flex: 1 }}>
          <Txt w={700}>{title}</Txt>
          <Txt size={12} color={colors.muted}>{text}</Txt>
        </View>
        <Icon name={selected ? "check-circle" : "circle"} size={20} color={selected ? colors.navy : colors.muted} />
      </Card>
    </Pressable>
  );
}

function Check({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ width: 24, height: 24, borderRadius: 7, marginTop: 1, alignItems: "center", justifyContent: "center", backgroundColor: checked ? colors.navy : "transparent", borderWidth: checked ? 0 : 1.5, borderColor: "#C9C2B8" }}>
        {checked ? <Icon name="check" size={15} color="#FFFFFF" /> : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

const DEMO_LEGAL: LegalInfo = { ready: true, provider: null, intermediary: null, versionOk: true };

export default function Checkout() {
  const router = useRouter();
  const catalog = useCatalog((s) => s.catalog);
  const session = useAuth((s) => s.session);
  const b = useBooking();
  const offer = catalog?.offers.find((o) => o.id === b.offeringId);
  const service = catalog?.services.find((s) => s.id === offer?.service_id);
  const district = catalog?.districts.find((d) => d.id === b.districtId);
  const addons = useMemo(() => (catalog ? catalog.addons.filter((a) => b.addons[a.id]) : []), [catalog, b.addons]);
  const basket = encodeBasket(addons.map((a) => ({ id: a.id, quantity: b.addons[a.id] })));

  const [consent, setConsent] = useState(false);
  const [early, setEarly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const demo = Boolean(catalog?.demo);
  const [savedState, setSaved] = useState<SavedAddress[]>([]);
  const saved = session ? savedState : [];
  const [saveAddr, setSaveAddr] = useState(false);
  // Konumdan adres (Getir kalıbı): mahalle ve sokak konumdan gelir, bina/kat/daire müşteri ekler.
  // Konum kullanıldıysa sipariş oluşunca varış noktası kaydedilir (canlı takip haritası ve ustanın yol tarifi).
  const { location: here, locating } = useCustomerLocation();
  const usedLocation = useRef(false);
  const [saveLabel, setSaveLabel] = useState("Ev");
  // Adres parçaları (Getir / Trendyol Go kalıbı): konumdan gelen satır + site adı, kat, daire.
  const [site, setSite] = useState("");
  const [floor, setFloor] = useState("");
  const [flat, setFlat] = useState("");
  const fullAddress = composeAddress({ line: b.address, site, floor, flat });
  // Konum açıksa adres satırı (mahalle, sokak) kendiliğinden gelir; müşteri yalnızca bina, kat ve daireyi ekler.
  const autoFilled = useRef(false);
  const autoLine = here?.source === "gps" && here.line && district && here.district === foldPlace(district.name) ? here.line : "";
  useEffect(() => {
    if (autoFilled.current || !autoLine || b.address.trim()) return;
    autoFilled.current = true;
    usedLocation.current = true;
    b.setAddress(autoLine);
    const building = here?.building;
    if (building) setTimeout(() => setSite((v) => v || building), 0);
  }, [autoLine]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!session) return;
    listAddresses().then(setSaved).catch(() => setSaved([]));
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Teklif ve sözleşme bilgisi seçime bağlı anahtarla tutulur; seçim değişince eski sonuç kendiliğinden geçersiz olur.
  const qKey = offer ? `${offer.id}:${basket}:${retry}` : "";
  const [remote, setRemote] = useState<{ key: string; quote?: Quote; error?: string } | null>(null);
  const [legalRes, setLegalRes] = useState<{ key: string; legal?: LegalInfo; error?: string } | null>(null);

  const demoQuote = useMemo<Quote | null>(() => {
    if (!demo || !offer) return null;
    const addonsMinor = addons.reduce((sum, a) => sum + a.price_minor * b.addons[a.id], 0);
    const service_price_minor = offer.price_minor + addonsMinor;
    const total = customerPrice(service_price_minor, 0);
    return {
      service_price_minor, base_price_minor: offer.price_minor, addons_minor: addonsMinor, customer_fee_minor: total - service_price_minor, total_minor: total, customer_fee_bps: 0, terms_version: "demo",
      addons: addons.map((a) => ({ id: a.id, name: a.name, quantity: b.addons[a.id], unit_price_minor: a.price_minor, total_minor: a.price_minor * b.addons[a.id] })),
    };
  }, [demo, offer, addons, b.addons]);

  useEffect(() => {
    if (!offer || demo) return;
    let alive = true;
    const key = qKey;
    fetchQuote(offer.id, basket).then((q) => alive && setRemote({ key, quote: q })).catch((e) => alive && setRemote({ key, error: errorText(e) }));
    if (session) fetchLegal(offer.id).then((l) => alive && setLegalRes({ key, legal: l })).catch((e) => alive && setLegalRes({ key, error: errorText(e) }));
    return () => { alive = false; };
  }, [qKey, session?.access_token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ödeme yöntemi: yalnızca açık olanlar. Şirket kurulana kadar kapıda ödeme; kart açılınca ikisi birden.
  const [options, setOptions] = useState<PaymentOptions | null>(demo ? { card: true, payAtDoor: true } : null);
  const [chosen, setChosen] = useState<PaymentMethod | null>(null);
  // Kapıda ödemede müşterinin tercihi (nakit / IBAN) ustaya sipariş notunda gider.
  const [doorPref, setDoorPref] = useState<"Nakit" | "IBAN">("Nakit");
  useEffect(() => {
    if (demo) return;
    let alive = true;
    fetchPaymentOptions().then((o) => alive && setOptions(o)).catch(() => alive && setOptions({ card: false, payAtDoor: false }));
    return () => { alive = false; };
  }, [demo, retry]);
  const method: PaymentMethod | null = options
    ? chosen && ((chosen === "CARD" && options.card) || (chosen === "PAY_AT_DOOR" && options.payAtDoor)) ? chosen : options.card ? "CARD" : options.payAtDoor ? "PAY_AT_DOOR" : null
    : null;

  const quote = demo ? demoQuote : remote?.key === qKey ? remote.quote ?? null : null;
  const legal = demo ? DEMO_LEGAL : legalRes?.key === qKey ? legalRes.legal ?? null : null;
  const loadError = demo ? "" : (remote?.key === qKey && remote.error) || (legalRes?.key === qKey && legalRes.error) || "";

  useEffect(() => {
    if (!quote || !service || !offer || !b.slot) return;
    b.setDocs({
      provider: legal?.provider ?? null, intermediary: legal?.intermediary ?? null,
      service: { name: service.name, variant: offer.variant_name, scope: service.scope, exclusions: service.exclusions },
      addons: quote.addons.map((l) => ({ name: l.name, quantity: l.quantity, total_minor: l.total_minor })),
      basePriceMinor: quote.base_price_minor, addonsMinor: quote.addons_minor, totalMinor: quote.total_minor, customerFeeMinor: quote.customer_fee_minor,
      durationMinutes: offer.duration_minutes, startsAt: b.slot.starts_at, address: fullAddress || null, district: district?.name ?? null,
      paymentMethod: method, withinWithdrawalPeriod: startsWithinWithdrawalPeriod(b.slot.starts_at),
    });
  }, [quote, legal, fullAddress, b.slot?.starts_at, method]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!catalog) return <Loading />;
  if (!offer || !service || !b.slot || !district) {
    return <SafeAreaView style={{ flex: 1 }}><Header title="Ödeme" /><Message title="Randevu eksik" text="Hizmet, ilçe ve saati seçip tekrar gel." action="Saat seç" onAction={() => router.replace("/randevu")} /></SafeAreaView>;
  }

  const earlyStart = startsWithinWithdrawalPeriod(b.slot.starts_at);
  const addressOk = fullAddress.length >= 10;
  const hereInDistrict = Boolean(here?.source === "gps" && here.lat != null && district && here.district === foldPlace(district.name));
  /** Konumdan gelen kesin adresi (mahalle, sokak, numara) yazar; site adı ayrı alana gelir, müşteri kat ve daireyi ekler. */
  const insertHere = (line: string, building?: string | null) => {
    usedLocation.current = true;
    b.setAddress(line);
    if (building) setSite((v) => v || building);
  };
  const locateHere = async () => {
    const result = await locate(true);
    if (typeof result === "string" || !district || result.district !== foldPlace(district.name)) return;
    if (result.line) insertHere(result.line, result.building); else usedLocation.current = true;
  };
  const needsLogin = !demo && !session;
  const ready = Boolean(quote && legal?.ready && addressOk && consent && (!earlyStart || early) && !needsLogin && method);

  const pay = async () => {
    if (!ready || !quote || !b.slot) return;
    if (demo) {
      // Demo: ödeme alınmaz; akışın devamı (takip, kapı kodu, onay) gösterilebilsin diye örnek sipariş oluşur.
      const id = uuid();
      useDemoOrders.getState().add({
        id, provider_id: offer.provider_id, offering_id: offer.id, service_name: service.name, variant_name: offer.variant_name, provider_name: offer.provider_name,
        district_name: district.name, address: fullAddress, starts_at: b.slot.starts_at, ends_at: b.slot.ends_at, total_minor: quote.total_minor,
        base_price_minor: quote.base_price_minor, addons: quote.addons, customer_fee_minor: quote.customer_fee_minor, payment_method: method ?? "CARD",
        payment_status: method === "PAY_AT_DOOR" ? "UNPAID" : "PAID", status: "CONFIRMED", created_at: new Date().toISOString(),
      });
      b.reset();
      router.dismissAll();
      router.push({ pathname: "/siparis/[id]", params: { id } });
      return;
    }
    setBusy(true); setError("");
    const key = b.idempotencyKey ?? uuid();
    b.setIdempotencyKey(key);
    try {
      const order = await placeOrder({
        offeringId: offer.id, districtId: district.id, startsAt: b.slot.starts_at, address: fullAddress, note: (method === "PAY_AT_DOOR" ? [`Ödeme: ${doorPref}`, b.note.trim()].filter(Boolean).join(" · ") : b.note.trim()).slice(0, 500) || null,
        addons: basket, expectedTotalMinor: quote.total_minor, termsVersion: quote.terms_version, earlyStartConsent: earlyStart && early, idempotencyKey: key,
        paymentMethod: method ?? "CARD",
      });
      if (saveAddr) await addAddress({ label: saveLabel, districtId: district.id, address: fullAddress }).catch(() => {});
      if (usedLocation.current && hereInDistrict && here?.lat != null && here.lng != null && (here.accuracy ?? 0) <= 250) {
        await api(`/api/commerce/orders/${order.id}`, { method: "POST", auth: true, body: { action: "destination", lat: here.lat, lng: here.lng } }).catch(() => {});
      }
      if (method === "PAY_AT_DOOR") {
        // Kapıda ödeme: kart sayfası yok; randevu kesinleşti, ödeme iş bitince ustaya yapılır.
        b.reset();
        router.dismissAll();
        router.push({ pathname: "/siparis/[id]", params: { id: order.id } });
        return;
      }
      const url = await startCardPayment(order.id);
      await WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET, toolbarColor: "#FFFFFF", controlsColor: colors.cta });
      b.reset();
      router.dismissAll();
      router.push({ pathname: "/siparis/[id]", params: { id: order.id, fromPayment: "1" } });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      if (["price_changed", "fee_changed", "fee_consent_required"].includes(code)) setRetry((r) => r + 1);
      if (["hold_expired", "slot_unavailable"].includes(code)) b.setSlot(null);
      if (code === "idempotency_conflict") b.setIdempotencyKey(null);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Header title="Ödeme" />
      <StepBar step={2} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 150 }} keyboardShouldPersistTaps="handled">
          <Txt size={26} w={800} style={{ letterSpacing: -0.5 }}>Siparişini onayla</Txt>
          {demo ? <Notice>Demo modundasın: gerçek ödeme alınmaz, örnek sipariş oluşur.</Notice> : null}

          <Card style={{ gap: 12 }}>
            <View>
              <Txt w={700}>{service.name}{offer.variant_name ? ` · ${offer.variant_name}` : ""}</Txt>
              <Txt size={13} color={colors.muted}>{offer.provider_name}</Txt>
            </View>
            <Divider />
            <Row><Icon name="calendar" size={17} color={colors.muted} /><Txt size={14}>{appointment(b.slot.starts_at)}</Txt></Row>
            <Row><Icon name="map-pin" size={17} color={colors.muted} /><Txt size={14}>İstanbul · {district.name}</Txt></Row>
          </Card>

          <Txt size={16} w={800}>Adres</Txt>
          {hereInDistrict && here?.line && !b.address.includes(here.line) ? (
            <Pressable accessibilityRole="button" onPress={() => insertHere(here.line!, here.building)}
              style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="map-pin" size={16} color={colors.orangeIcon} />
              <Txt size={14} w={600} style={{ flex: 1 }} lines={2}>{[here.line, here.building].filter(Boolean).join(" · ")}</Txt>
              <Txt size={13} w={700} color={colors.orangeText}>Adrese ekle</Txt>
            </Pressable>
          ) : !hereInDistrict && !demo ? (
            <Pressable accessibilityRole="button" onPress={() => void locateHere()} disabled={locating}
              style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8 }}>
              {locating ? <ActivityIndicator color={colors.muted} /> : <Icon name="navigation" size={16} color={colors.orangeIcon} />}
              <Txt size={14} w={600}>{locating ? "Konumun bulunuyor…" : "Konumumu kullan"}</Txt>
            </Pressable>
          ) : null}
          {here?.source === "gps" && here.district && !hereInDistrict ? <Txt size={12} color={colors.muted}>Konumun başka bir ilçede görünüyor; bu sipariş {district.name} için.</Txt> : null}
          {saved.filter((a) => a.district_id === district.id).length ? (
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              {saved.filter((a) => a.district_id === district.id).map((a) => (
                <Chip key={a.id} label={a.label} icon="map-pin" selected={fullAddress === a.address.trim()} onPress={() => { b.setAddress(a.address); setSite(""); setFloor(""); setFlat(""); setSaveAddr(false); }} />
              ))}
            </Row>
          ) : null}
          <TextInput
            value={b.address}
            onChangeText={b.setAddress}
            multiline
            maxLength={1000}
            autoComplete="street-address"
            placeholder="Mahalle, cadde/sokak, bina no"
            placeholderTextColor={colors.muted}
            accessibilityLabel={`Adres, ${district.name}`}
            style={{ minHeight: 84, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, padding: 14, fontFamily: fonts[400], fontSize: 15, color: colors.navy, textAlignVertical: "top" }}
          />
          <TextInput value={site} onChangeText={setSite} maxLength={80} placeholder="Site / apartman adı (örn. My Towerland B Blok)" placeholderTextColor={colors.muted}
            accessibilityLabel="Site ya da apartman adı" autoComplete="address-line2"
            style={{ minHeight: 50, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 14, fontFamily: fonts[400], fontSize: 15, color: colors.navy }} />
          <Row gap={10}>
            <TextInput value={floor} onChangeText={setFloor} maxLength={6} keyboardType="number-pad" placeholder="Kat" placeholderTextColor={colors.muted} accessibilityLabel="Kat"
              style={{ flex: 1, minHeight: 50, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 14, fontFamily: fonts[400], fontSize: 15, color: colors.navy }} />
            <TextInput value={flat} onChangeText={setFlat} maxLength={8} placeholder="Daire" placeholderTextColor={colors.muted} accessibilityLabel="Daire"
              style={{ flex: 1, minHeight: 50, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, paddingHorizontal: 14, fontFamily: fonts[400], fontSize: 15, color: colors.navy }} />
          </Row>
          {fullAddress ? <Txt size={12} color={colors.muted}>Ustana giden adres: {fullAddress}</Txt> : null}
          <TextInput
            value={b.note}
            onChangeText={b.setNote}
            multiline
            maxLength={500}
            placeholder="Ustaya not (isteğe bağlı) — örn. zil çalışmıyor, gelince arayın"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Ustaya not"
            style={{ minHeight: 64, borderRadius: 16, backgroundColor: colors.card, boxShadow: shadow.card, padding: 14, fontFamily: fonts[400], fontSize: 15, color: colors.navy, textAlignVertical: "top" }}
          />

          {session && addressOk && !saved.some((a) => a.address.trim() === fullAddress) ? (
            <View style={{ gap: 10 }}>
              <Check checked={saveAddr} onToggle={() => setSaveAddr((v) => !v)}><Txt size={14}>Bu adresi sonraki siparişler için kaydet</Txt></Check>
              {saveAddr ? <Row gap={8} style={{ paddingLeft: 36 }}>{["Ev", "İş", "Annemler"].map((l) => <Chip key={l} label={l} selected={saveLabel === l} onPress={() => setSaveLabel(l)} />)}</Row> : null}
            </View>
          ) : null}

          <Txt size={16} w={800}>Ödeme yöntemi</Txt>
          {!options ? <Loading label="Ödeme seçenekleri…" /> : null}
          {options?.card ? <PayOption icon="credit-card" title="Kartla öde" text="iyzico güvenli ödeme sayfası · 3D Secure" selected={method === "CARD"} onPress={() => setChosen("CARD")} /> : null}
          {options?.payAtDoor ? <PayOption icon="dollar-sign" title="Nakit" text="İş bitince ustana nakit verirsin" selected={method === "PAY_AT_DOOR" && doorPref === "Nakit"} onPress={() => { setChosen("PAY_AT_DOOR"); setDoorPref("Nakit"); }} /> : null}
          {options?.payAtDoor ? <PayOption icon="send" title="IBAN ile havale" text="İş bitince ustanın IBAN'ına gönderirsin; IBAN iş başlayınca görünür" selected={method === "PAY_AT_DOOR" && doorPref === "IBAN"} onPress={() => { setChosen("PAY_AT_DOOR"); setDoorPref("IBAN"); }} /> : null}
          {options && !options.card && options.payAtDoor ? <Txt size={12} color={colors.muted}>Kartla online ödeme yakında.</Txt> : null}
          {options && !method ? <Notice tone="error">Ödeme şu an kapalı. Biraz sonra yeniden dene.</Notice> : null}

          {method === "CARD" ? <Notice tone="success">Paran güvende: iş bitip sen onaylayana kadar ustaya geçmez.</Notice> : null}
          {method === "PAY_AT_DOOR" ? <Notice tone="success">Usta işe başlamadan ödeme isteyemez. İş bitince ödersin; sorun olursa sipariş ekranından destek iste.</Notice> : null}

          {loadError ? (
            <View style={{ gap: 10 }}><Notice tone="error">{loadError}</Notice><Button label="Tekrar dene" size="md" variant="secondary" onPress={() => setRetry((r) => r + 1)} /></View>
          ) : !quote ? (
            <View style={{ height: 120 }}><Loading label="Toplam hesaplanıyor…" /></View>
          ) : (
            <Card style={{ gap: 10 }}>
              <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>{service.name}</Txt><Txt size={14} w={600} tabular>{money(quote.base_price_minor)}</Txt></Row>
              {quote.addons.map((l) => (
                <Row key={l.id} style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>{l.name}{l.quantity > 1 ? ` × ${l.quantity}` : ""}</Txt><Txt size={14} w={600} tabular>{money(l.total_minor)}</Txt></Row>
              ))}
              {quote.customer_fee_minor > 0 ? <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>Hizmet bedeli</Txt><Txt size={14} w={600} tabular>{money(quote.customer_fee_minor)}</Txt></Row> : null}
              <Divider />
              <Row style={{ justifyContent: "space-between" }}><Txt size={17} w={800}>Toplam</Txt><Txt size={17} w={800} tabular>{money(quote.total_minor)}</Txt></Row>
            </Card>
          )}

          <NextSteps />

          {needsLogin ? (
            <Card style={{ gap: 10 }}>
              <Txt w={700}>Siparişi tamamlamak için giriş yap</Txt>
              <Txt size={14} color={colors.muted}>{"Ön bilgilendirme formunda ustanın ve FUWU'nun bilgileri yer alır. Seçimlerin korunur."}</Txt>
              <Button label="Giriş yap" size="md" onPress={() => router.push("/giris")} />
            </Card>
          ) : legal && !legal.ready && !demo ? (
            <Notice tone="error">{legal.versionOk ? "Satıcı bilgileri tamamlanmadığı için bu hizmet şu anda satın alınamıyor. Başka bir usta seçebilirsin." : "Sözleşme metni güncellendi. Uygulamayı güncelle."}</Notice>
          ) : (
            <View style={{ gap: 14 }}>
              <Card style={{ gap: 6, backgroundColor: colors.lineSoft, boxShadow: "none" }}>
                <Txt w={700}>{WITHDRAWAL_DAYS} gün cayma hakkın var</Txt>
                <Txt size={13} color={colors.navy2}>
                  {earlyStart
                    ? "Randevun bu süre içinde. Hizmetin bu randevuda başlamasını onaylarsan, usta hizmete başladığı anda cayma hakkın sona erer; o ana kadar ücretsiz vazgeçebilirsin."
                    : "Randevun 14 günden sonra; cayma süresinin tamamında ücretsiz vazgeçebilirsin."}
                </Txt>
              </Card>
              <Check checked={consent} onToggle={() => setConsent((v) => !v)}>
                <Txt size={14}>
                  <Txt size={14} w={700} style={{ textDecorationLine: "underline" }}>Ön bilgilendirme formunu</Txt> ve mesafeli hizmet sözleşmesini okudum, onaylıyorum. Toplam tutarı ve hizmet bedelini kabul ediyorum.
                </Txt>
              </Check>
              <Pressable accessibilityRole="link" onPress={() => router.push("/belge")} style={{ alignSelf: "flex-start" }}>
                <Txt size={14} w={700} style={{ textDecorationLine: "underline" }}>Formu ve sözleşmeyi oku</Txt>
              </Pressable>
              {earlyStart ? (
                <Check checked={early} onToggle={() => setEarly((v) => !v)}>
                  <Txt size={14}>Hizmetin cayma süresi dolmadan, seçtiğim randevuda başlamasını istiyorum. Usta hizmete başladıktan sonra cayma hakkımı kullanamayacağımı biliyorum.</Txt>
                </Check>
              ) : null}
            </View>
          )}

          {error ? <Notice tone="error">{error}</Notice> : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomBar>
        <Button label={method === "PAY_AT_DOOR" ? (quote ? `Randevuyu onayla · ${money(quote.total_minor)}` : "Randevuyu onayla") : quote ? `Güvenle öde · ${money(quote.total_minor)}` : "Güvenle öde"} icon={method === "PAY_AT_DOOR" ? "check" : "lock"} disabled={!ready} loading={busy} onPress={pay} />
        {!addressOk && quote ? <Txt size={12} color={colors.muted} center>Devam etmek için adresini yaz.</Txt> : <Txt size={12} color={colors.muted} center>{method === "PAY_AT_DOOR" ? "Ödemeyi iş bitince ustaya yaparsın." : "Ödeme altyapısı: iyzico · 3D Secure"}</Txt>}
      </BottomBar>
    </SafeAreaView>
  );
}
