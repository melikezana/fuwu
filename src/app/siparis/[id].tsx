import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { Alert, Platform, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Divider, Header, Icon, Loading, Message, Notice, Row, Txt } from "@/components/ui";
import { ApiError, errorText } from "@/lib/api";
import { readPref, writePref } from "@/lib/prefs";
import { attestArrival, decideExtra, getOrder, getOrderExtras, getOrderProvider, getOrderTransfer, issueDoorCode, type OrderExtra, type PayTransfer, progressStep, sendReview, setOrderStatus, startCardPayment, statusText } from "@/lib/commerce";
import { appointment, clock, money } from "@/lib/format";
import type { Order } from "@/lib/types";
import { advanceDemo, demoNextLabel, useDemoOrders } from "@/store/demoOrders";
import { distanceText, usePresence } from "@/lib/presence";
import { useCatalog } from "@/store/catalog";
import { MapCard } from "@/components/MapCard";
import { registerForPush } from "@/lib/push";
import { DEMO_HOME, callAvailable, orderCrew, orderGuide, startCall, trackingPoints, type OrderCrew, type OrderGuide, type Position } from "@/lib/contact";
import { meters, stageAlert, stageFor, type TrackStage } from "@/lib/track";
import { colors, fonts, shadow } from "@/theme";

const ACTIVE: Order["status"][] = ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];
const CALLABLE: Order["status"][] = ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"];
const CHAT_WINDOW_MS = 24 * 60 * 60 * 1000;


export default function OrderScreen() {
  const { id, fromPayment } = useLocalSearchParams<{ id: string; fromPayment?: string }>();
  const router = useRouter();
  const [remoteOrder, setOrder] = useState<Order | null | undefined>(undefined);
  const demo = Boolean(useCatalog((s) => s.catalog?.demo));
  const demoOrder = useDemoOrders((s) => s.orders.find((o) => o.id === id));
  const order = demo ? demoOrder ?? null : remoteOrder;
  const [photo, setPhoto] = useState<string | null>(null);
  const [canCall, setCanCall] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Kapı kodu sunucuda saklanmaz (yalnızca özeti); ekran kapanıp açılınca kaybolmasın diye süresi bitene kadar cihazda tutulur.
  type DoorCode = { code: string; expires_at: string };
  const codeKey = `doorCode:${id}`;
  const [code, setCodeState] = useState<DoorCode | null>(() => readPref<DoorCode | null>(codeKey, null));
  const setCode = (value: DoorCode | null) => { setCodeState(value); writePref(codeKey, value); };
  const [now, setNow] = useState(() => Date.now());
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [reviewed, setReviewed] = useState(false);

  const [extras, setExtras] = useState<OrderExtra[]>([]);
  const [extrasMinor, setExtrasMinor] = useState(0);
  const load = useCallback(async () => {
    try {
      const fresh = await getOrder(id);
      setOrder(fresh);
      // İş sırasında usta ek iş önerebilir; onaylananlar kapıda ödenecek toplama eklenir.
      if (fresh && ["IN_PROGRESS", "COMPLETED", "DISPUTED"].includes(fresh.status)) {
        getOrderExtras(id).then((x) => { setExtras(x.changes); setExtrasMinor(x.extrasMinor); }).catch(() => {});
      }
      // İş başladıysa ya da sipariş kapandıysa cihazdaki kapı kodu silinir.
      if (fresh && !["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(fresh.status)) writePref(`doorCode:${id}`, null);
    } catch (e) { setError(errorText(e)); }
  }, [id]);

  useEffect(() => {
    // Sipariş ekranı açılınca veri okunur (veri yükleme etkisi).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    getOrderProvider(id).then((p) => setPhoto(p?.profile_image_url ?? null)).catch(() => {});
    callAvailable(id).then(setCanCall).catch(() => {});
  }, [id, load]);

  // Nakit ya da IBAN: iş başlayınca ustanın IBAN'ı (eklediyse) gösterilir.
  const [transfer, setTransfer] = useState<PayTransfer | null>(null);
  const payStage = Boolean(order && order.payment_method === "PAY_AT_DOOR" && order.status === "IN_PROGRESS");
  useEffect(() => {
    if (!payStage) return;
    let alive = true;
    getOrderTransfer(id).then((t) => { if (alive) setTransfer(t); }).catch(() => {});
    return () => { alive = false; };
  }, [payStage, id]);

  // Aktif siparişte durum düzenli yenilenir (ödeme sonucu, usta yolda, iş bitti).
  useEffect(() => {
    if (!order || !ACTIVE.includes(order.status)) return;
    const timer = setInterval(load, order.status === "PENDING_PAYMENT" ? 5000 : 20000);
    return () => clearInterval(timer);
  }, [order?.status, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // İki taraflı konum (Martı TAG kalıbı): ikiniz yan yana gelince kapı kodu kendiliğinden belirir.
  const { presence, permission, request, sendNow, closed: presenceClosed, error: presenceError, active: presenceActive } = usePresence(id, order?.status);
  const doorStage = Boolean(order && ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status));
  const liveCode = code && Date.parse(code.expires_at) > now ? code : null;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const asked = useRef(0);
  useEffect(() => {
    if (!order || !presence?.near || liveCode || !doorStage || Date.now() - asked.current < 60000) return;
    asked.current = Date.now();
    issueDoorCode(order.id).then((c) => { setCode(c); setNow(Date.now()); }).catch((e) => {
      setError(e instanceof ApiError && e.code === "code_locked"
        ? "Kod bu sipariş için az önce oluşturuldu. Bu cihazda görünmüyorsa en geç 15 dakika içinde yenisi kendiliğinden oluşur."
        : errorText(e));
    });
  }, [presence?.near, order?.status, liveCode, now]); // eslint-disable-line react-hooks/exhaustive-deps

  // Usta yoldayken iki taraflı canlı takip (Martı TAG gibi): yalnızca bu siparişte ve yolda iken, 5 saniyede bir.
  const [providerPos, setProviderPos] = useState<Position | null>(null);
  const [home, setHome] = useState<Position | null>(null);
  // Varış noktası: müşteri adresi konumdan seçtiyse sunucudan; yoksa müşterinin o anki konumu.
  const [destination, setDestination] = useState<Position | null>(null);
  // Usta işi ekibinden birine atadıysa müşteri gelecek kişinin adını görür (kapıda karşılaştırır).
  const [crew, setCrew] = useState<OrderCrew | null>(null);
  const crewStage = order ? ["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(order.status) : false;
  useEffect(() => {
    if (!crewStage) return;
    let alive = true;
    orderCrew(id).then((c) => { if (alive) setCrew(c); }).catch(() => {});
    return () => { alive = false; };
  }, [id, crewStage, order?.status]);
  // Bildirim izni bağlamında istenir: aktif bir siparişi olan müşteriye, ustası yola çıkınca haber vermek için.
  const activeOrder = order ? ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS"].includes(order.status) : false;
  useEffect(() => { if (activeOrder) void registerForPush({ prompt: true }); }, [activeOrder]);

  // Fuwi hazırlık kartı: usta gelmeden önce yapılacak kolay adımlar (yalnızca onaylı ve yoldaki siparişte).
  const [guide, setGuide] = useState<OrderGuide | null>(null);
  const guideStage = order ? ["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status) : false;
  useEffect(() => {
    if (!guideStage) return;
    let alive = true;
    orderGuide(id).then((g) => { if (alive) setGuide(g); }).catch(() => {});
    return () => { alive = false; };
  }, [id, guideStage]);
  const onTheWay = order?.status === "PROVIDER_ON_THE_WAY";
  useEffect(() => {
    if (!onTheWay) return;
    let alive = true;
    const tick = () => trackingPoints(id).then((p) => { if (alive) { setProviderPos(p.provider); setDestination(p.destination); } }).catch(() => {});
    tick();
    // Senin konumun yalnızca bu ekranda ve izin verildiyse okunur; ustaya koordinat gitmez, yalnızca mesafe.
    let watch: Location.LocationSubscription | null = null;
    if (!demo) {
      Location.getLastKnownPositionAsync().then((p) => { if (alive && p) setHome({ lat: p.coords.latitude, lng: p.coords.longitude }); }).catch(() => {});
      Location.getForegroundPermissionsAsync().then(({ granted }) => {
        if (!granted || !alive) return;
        return Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 10000, distanceInterval: 15 }, (p) => setHome({ lat: p.coords.latitude, lng: p.coords.longitude }))
          .then((sub) => { if (alive) watch = sub; else sub.remove(); });
      }).catch(() => {});
    }
    const timer = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(timer); watch?.remove(); };
  }, [onTheWay, id, demo, order?.demo_distance_m]);
  const homePos = demo ? DEMO_HOME : destination ?? home;
  const distance = providerPos && homePos ? Math.round(meters(providerPos, homePos)) : null;
  const stage: TrackStage | null = distance == null ? null : stageFor(distance);
  // Aşama değişince (yaklaşıyor, kapıda) titreşim ve kısa uyarı: Martı'daki "sürücü yaklaştı" gibi.
  const [arrivalNote, setArrivalNote] = useState<string | null>(null);
  const lastStage = useRef<TrackStage | null>(null);
  useEffect(() => {
    if (!stage || stage === lastStage.current) return;
    const first = lastStage.current === null;
    lastStage.current = stage;
    if (first && stage === "way") return;
    const note = stageAlert(stage);
    if (!note) return;
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setArrivalNote(note); // eslint-disable-line react-hooks/set-state-in-effect
  }, [stage]);

  const [calling, setCalling] = useState(false);
  const call = async () => {
    setCalling(true);
    try { Alert.alert("FUWU numarasıyla arama", await startCall(id)); } catch (e) { Alert.alert("Arama başlatılamadı", errorText(e)); } finally { setCalling(false); }
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError("");
    try { await fn(); await load(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  if (order === undefined) return <SafeAreaView style={{ flex: 1 }}>{error ? <Message icon="wifi-off" title="Sipariş yüklenemedi" text={error} action="Tekrar dene" onAction={load} /> : <Loading />}</SafeAreaView>;
  if (!order) return <SafeAreaView style={{ flex: 1 }}><Header title="Sipariş" /><Message icon="search" title="Sipariş bulunamadı" action="Siparişlerim" onAction={() => router.replace("/siparisler")} /></SafeAreaView>;

  const step = progressStep(order.status);
  const canCancel = ["PENDING_PAYMENT", "CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status);
  const initials = order.provider_name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  const cancel = () =>
    Alert.alert("Siparişi iptal et", "Siparişi iptal etmek (sözleşmeden caymak) istediğine emin misin? Ücret alınmaz.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "İptal et", style: "destructive", onPress: () => run(() => setOrderStatus(order.id, "CANCELLED")) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <Header title="Siparişim" onBack={() => (router.canGoBack() ? router.back() : router.replace("/siparisler"))} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 14 }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={colors.muted} />}>
        <View style={{ padding: 18, borderRadius: 24, backgroundColor: colors.navy, gap: 16, boxShadow: shadow.raised }}>
          <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={13} color={colors.onNavyMuted} lines={1}>{order.service_name}</Txt>
              <Txt size={26} w={800} color="#FFFFFF" style={{ letterSpacing: -0.4, lineHeight: 30 }}>{statusText[order.status]}</Txt>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Txt size={22} w={800} color="#FFFFFF">{clock(order.starts_at)}</Txt>
              <Txt size={12} color={colors.onNavyMuted}>randevu</Txt>
            </View>
          </Row>
          {step >= 0 ? (
            <View style={{ gap: 6 }}>
              <Row gap={6}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? colors.orange : colors.navyLine }} />)}</Row>
              <Row gap={6}>{["Onaylandı", "Yolda", "İşte", "Bitti"].map((l, i) => <Txt key={l} size={11} w={600} color={i === step ? "#FFFFFF" : colors.onNavyMuted} style={{ flex: 1 }}>{l}</Txt>)}</Row>
            </View>
          ) : null}
        </View>

        {order.status === "PENDING_PAYMENT" ? (
          <View style={{ gap: 10 }}>
            <Notice>{fromPayment ? "Ödeme sonucun kontrol ediliyor; birkaç saniye içinde güncellenir." : "Randevun ödeme için kısa süreliğine ayrıldı."}</Notice>
            <Button label="Ödemeyi tamamla" icon="credit-card" loading={busy} onPress={() => run(async () => { const url = await startCardPayment(order.id); await WebBrowser.openBrowserAsync(url); })} />
          </View>
        ) : null}
        {order.status === "PAYMENT_FAILED" ? <Notice tone="error">Ödeme alınamadı. Kartından tutar çekilmediyse yeni bir saat seçip tekrar deneyebilirsin.</Notice> : null}

        {guide && guideStage ? (
          <Card style={{ gap: 8 }}>
            <Row gap={8}><Icon name="clipboard" size={18} color={colors.orangeIcon} /><Txt w={800}>Usta gelmeden önce</Txt></Row>
            {guide.prepare.map((item) => <Txt key={item} size={14}>{`• ${item}`}</Txt>)}
            {guide.included ? <Txt size={13} color={colors.muted}>{`Dahil: ${guide.included}`}</Txt> : null}
            {guide.askedQuestions.length ? <Txt size={13} color={colors.muted}>{`Ustan sorabilir: ${guide.askedQuestions.join(" · ")}`}</Txt> : null}
            <Txt size={12} color={colors.muted}>{guide.source === "ai" ? "Fuwi siparişinden hazırladı; yerinde incelemenin yerini tutmaz." : "Fuwi'nin bu hizmet için genel önerileri."}</Txt>
          </Card>
        ) : null}

        <Card style={{ gap: 14 }}>
          <Row gap={12}>
            {photo ? <Image source={{ uri: photo }} style={{ width: 56, height: 56, borderRadius: 28 }} contentFit="cover" accessibilityLabel={order.provider_name} />
              : <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.lineSoft, alignItems: "center", justifyContent: "center" }}><Txt w={800}>{initials}</Txt></View>}
            <View style={{ flex: 1 }}>
              <Txt size={16} w={700}>{order.provider_name}</Txt>
              <Txt size={13} color={colors.muted}>{crew ? "Usta · işi ekibinden birine verdi" : "Ustan · fotoğraf ve adla karşılaştır"}</Txt>
              {crew ? <Txt size={13} w={700} style={{ marginTop: 4 }}>{`Gelecek kişi: ${crew.name}`}</Txt> : null}
              {crew ? <Txt size={12} color={colors.muted}>İşe başlarken yüzü Face ID ile doğrulanır; kapıda adını sorabilirsin.</Txt> : null}
            </View>
          </Row>
          {CALLABLE.includes(order.status) || (order.status === "COMPLETED" && now - Date.parse(order.updated_at ?? order.ends_at) < CHAT_WINDOW_MS) ? (
            <>
              <Row gap={10}>
                <Button label="Mesaj" icon="message-circle" variant="secondary" size="md" style={{ flex: 1 }} onPress={() => router.push({ pathname: "/mesaj/[id]", params: { id: order.id, name: order.provider_name } })} />
                {canCall && CALLABLE.includes(order.status) ? <Button label="Ara" icon="phone" variant="secondary" size="md" style={{ flex: 1 }} loading={calling} onPress={call} /> : null}
              </Row>
              <Row gap={6}><Icon name="shield" size={13} color={colors.muted} /><Txt size={12} color={colors.muted} style={{ flex: 1 }}>{canCall ? "Arama ve mesajlar FUWU numarası üzerinden; numaranız birbirinize görünmez." : "Numaralarınız gizli; uygulamadan yazışırsınız."}</Txt></Row>
            </>
          ) : null}
        </Card>

        {onTheWay && providerPos ? (
          <View style={{ gap: 8 }}>
            <MapCard provider={providerPos} home={homePos} stage={stage} distance={distance} />
            {arrivalNote ? (
              <Row gap={8} style={{ padding: 12, borderRadius: 14, backgroundColor: stage === "door" ? colors.mint : colors.peach }} >
                <Icon name="bell" size={15} color={stage === "door" ? colors.greenDark : colors.orangeText} />
                <Txt size={14} w={600} style={{ flex: 1 }}>{arrivalNote}</Txt>
              </Row>
            ) : !homePos ? (
              <Txt size={13} color={colors.muted}>Konumunu açarsan ustanın sana ne kadar uzak olduğunu da görürsün.</Txt>
            ) : null}
          </View>
        ) : null}

        {presenceActive ? (
          <Card style={{ gap: 10 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt w={700}>Konum doğrulaması</Txt>
              <View style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: "center", backgroundColor: presence?.near || (order.status === "IN_PROGRESS" && presence?.customer_at_site) ? colors.mint : colors.lineSoft }}>
                <Txt size={12} w={700} color={presence?.near || (order.status === "IN_PROGRESS" && presence?.customer_at_site) ? colors.greenDark : colors.navy2}>
                  {permission !== "granted" ? "Konumun kapalı" : presence?.near ? "Yan yanasınız" : "Konumun açık"}
                </Txt>
              </View>
            </Row>
            <Row gap={10}>
              <Icon name="map-pin" size={17} color={colors.navy} />
              <Txt size={14} style={{ flex: 1 }}>
                {presenceClosed ? "Konum paylaşımı randevudan 3 saat önce açılır. O zaman bu ekranı yeniden aç."
                  : permission !== "granted" ? "Kapı kodu ve iş bitiş onayı için konumunu açman gerekiyor."
                  : !presence ? "Konumun alınıyor…"
                  : !presence.provider_shared ? "Usta konumunu henüz açmadı."
                  : presence.near ? `Usta yanında (${distanceText(presence.distance_m ?? 0)}).`
                  : `Usta ${distanceText(presence.distance_m ?? 0)} uzakta.`}
              </Txt>
            </Row>
            {permission !== "granted" ? <Button label="Konumumu aç" icon="navigation" size="md" onPress={request} /> : null}
            {presenceError ? <Txt size={13} color={colors.danger}>{presenceError}</Txt> : null}
            <Txt size={12} color={colors.muted}>Ustaya koordinatın değil yalnızca mesafe gösterilir. Konum yalnızca bu ekran açıkken paylaşılır, sipariş kapanınca silinir.</Txt>
          </Card>
        ) : null}

        {["CONFIRMED", "PROVIDER_ON_THE_WAY"].includes(order.status) ? (
          <View style={{ padding: 18, borderRadius: 22, backgroundColor: colors.navy, gap: 14, boxShadow: shadow.raised }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Txt w={700} color="#FFFFFF">Kapı doğrulama kodu</Txt>
              <Icon name="lock" size={18} color={colors.onNavyMuted} />
            </Row>
            {liveCode ? (
              <>
                <Row gap={6}>{liveCode.code.split("").map((d, i) => (
                  <View key={i} style={{ flex: 1, height: 58, borderRadius: 14, backgroundColor: "rgba(255, 255, 255, 0.08)", borderWidth: 1, borderColor: "rgba(255, 255, 255, 0.16)", alignItems: "center", justifyContent: "center" }}><Txt size={26} w={800} color="#FFFFFF">{d}</Txt></View>
                ))}</Row>
                <Txt size={13} color={colors.onNavyMuted}>{`Son geçerlilik saati: ${clock(liveCode.expires_at)}. Usta kapıya gelince bu kodu ona söyle; hizmet bu kodla başlar.`}</Txt>
              </>
            ) : (
              <>
                <Txt size={13} color={colors.onNavyMuted}>{code ? "Kodun süresi doldu. Usta yanındayken yenisi burada kendiliğinden oluşur." : "Usta yanına geldiğinde, ikinizin de konumu açıkken kod burada kendiliğinden belirir. Kod 15 dakika geçerlidir ve bir kez kullanılabilir."}</Txt>
                {/* Konum yan yana göstermezse (bina içi sinyal, izin kapalı): müşteri beyanıyla kod açılır; usta yine Face ID ile doğrular. */}
                <Pressable accessibilityRole="button" disabled={busy} hitSlop={6} onPress={() => Alert.alert(
                  "Usta yanında mı?",
                  "Kapındaki kişinin profil fotoğrafıyla aynı usta olduğundan emin ol. Kodu yalnızca ona söyle.",
                  [{ text: "Vazgeç", style: "cancel" }, { text: "Evet, kodu göster", onPress: () => void run(async () => { const c = await attestArrival(order.id); setCode(c); setNow(Date.now()); }) }],
                )} style={{ alignSelf: "flex-start", paddingVertical: 8 }}>
                  <Txt size={14} w={700} color="#FFFFFF" style={{ textDecorationLine: "underline" }}>Konum çalışmıyor mu? Usta yanımda, kodu göster</Txt>
                </Pressable>
              </>
            )}
          </View>
        ) : null}

        {extras.length > 0 ? (
          <Card style={{ gap: 10 }}>
            <Row gap={8}><Icon name="plus-circle" size={18} color={colors.navy} /><Txt w={800}>Ek işler</Txt></Row>
            <Txt size={13} color={colors.muted}>Usta işte çıkan ek işi burada önerir. Onaylamadan tutara eklenmez.</Txt>
            {extras.map((x) => (
              <View key={x.id} style={{ gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: x.status === "proposed" ? colors.orange : colors.line, backgroundColor: x.status === "proposed" ? colors.peach : colors.card, opacity: x.status === "declined" ? 0.6 : 1 }}>
                <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt w={700}>{`${x.title || x.scope}${(x.quantity ?? 1) > 1 ? ` × ${x.quantity}` : ""}`}</Txt>
                    <Txt size={12} color={colors.muted}>{x.status === "accepted" ? "Onaylandı" : x.status === "declined" ? "Onaylanmadı" : "Onayını bekliyor"}</Txt>
                  </View>
                  <Txt w={800} tabular>{`+${money(x.extra_minor)}`}</Txt>
                </Row>
                {x.status === "proposed" ? (
                  <Row gap={8}>
                    <View style={{ flex: 1 }}><Button label={`Onayla · +${money(x.extra_minor)}`} icon="check" size="md" loading={busy} onPress={() => run(async () => { await decideExtra(order.id, x.id, true); void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); })} /></View>
                    <Button label="Reddet" variant="secondary" size="md" disabled={busy} onPress={() => run(() => decideExtra(order.id, x.id, false))} />
                  </Row>
                ) : null}
              </View>
            ))}
            <Divider />
            <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>Hizmet</Txt><Txt size={14} w={600}>{money(order.total_minor)}</Txt></Row>
            {extrasMinor > 0 ? <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>Ek işler</Txt><Txt size={14} w={600}>{`+${money(extrasMinor)}`}</Txt></Row> : null}
            <Row style={{ justifyContent: "space-between" }}><Txt w={800}>{order.payment_method === "PAY_AT_DOOR" ? "Kapıda ödenecek" : "Toplam"}</Txt><Txt w={800}>{money(order.total_minor + extrasMinor)}</Txt></Row>
          </Card>
        ) : null}

        {payStage ? (
          <Card style={{ gap: 10 }}>
            <Row gap={8}><Icon name="credit-card" size={18} color={colors.navy} /><Txt w={800}>Ödeme: nakit ya da IBAN</Txt></Row>
            <Txt size={14} color={colors.muted}>{`İş bitince ${money(order.total_minor + extrasMinor)} tutarı${extrasMinor > 0 ? " (onayladığın ek işler dahil)" : ""} ustana nakit verebilir ya da IBAN'ına gönderebilirsin. İş bitmeden ödeme yapma.`}</Txt>
            {transfer ? (
              <View style={{ gap: 6 }}>
                <Txt size={13} color={colors.muted}>Alıcı</Txt>
                <Txt w={700}>{transfer.holder}</Txt>
                <Txt size={13} color={colors.muted}>IBAN</Txt>
                <Txt w={700} style={{ letterSpacing: 0.5 }}>{transfer.iban.replace(/(.{4})/g, "$1 ").trim()}</Txt>
                <Txt size={13} color={colors.muted}>{`Açıklama: FUWU ${order.id.slice(0, 8).toUpperCase()}`}</Txt>
                <Button label="IBAN'ı kopyala" icon="copy" variant="secondary" size="md" onPress={() => { void Clipboard.setStringAsync(transfer.iban); Alert.alert("Kopyalandı", "IBAN panoya kopyalandı."); }} />
              </View>
            ) : <Txt size={14}>{"Usta IBAN eklememiş. Nakit öde ya da IBAN'ını ustandan iste."}</Txt>}
          </Card>
        ) : null}

        {order.status === "IN_PROGRESS" && order.service_completed_at ? (
          <Card style={{ gap: 10 }}>
            <Txt w={700}>Usta işi bitirdiğini bildirdi</Txt>
            <Txt size={14} color={colors.muted}>{order.payment_method === "PAY_AT_DOOR"
              ? `İş tamamsa ${money(order.total_minor + extrasMinor)} tutarı ustana öde ve hizmeti onayla. Onay, iş adresindeyken ve konumun açıkken verilir. Bir sorun varsa ödemeden destek iste.`
              : "Hizmet senin onayınla kapanır ve ödeme ustaya o zaman geçer. Onay, iş adresindeyken ve konumun açıkken verilir. Bir sorun varsa onaylamadan destek iste."}</Txt>
            <Button label="Hizmeti onayla" icon="check" loading={busy} onPress={() => run(async () => { await sendNow(); await setOrderStatus(order.id, "COMPLETED"); })} />
          </Card>
        ) : null}

        {order.payment_status === "PAID" && ACTIVE.includes(order.status) ? (
          <Notice tone="success">{money(order.total_minor)} FUWU güvencesinde; iş bitip sen onaylayınca ustaya geçer.</Notice>
        ) : null}

        <Card style={{ gap: 10 }}>
          <Row gap={8}><Icon name="calendar" size={16} color={colors.muted} /><Txt size={14}>{appointment(order.starts_at)}</Txt></Row>
          <Row gap={8} style={{ alignItems: "flex-start" }}><Icon name="map-pin" size={16} color={colors.muted} /><Txt size={14} style={{ flex: 1 }}>{order.district_name} · {order.address}</Txt></Row>
          <Divider />
          {order.base_price_minor ? <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>{order.service_name}</Txt><Txt size={14} w={600}>{money(order.base_price_minor)}</Txt></Row> : null}
          {(order.addons ?? []).map((l) => <Row key={l.id} style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>{l.name}{l.quantity > 1 ? ` × ${l.quantity}` : ""}</Txt><Txt size={14} w={600}>{money(l.total_minor)}</Txt></Row>)}
          {order.customer_fee_minor ? <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>Hizmet bedeli</Txt><Txt size={14} w={600}>{money(order.customer_fee_minor)}</Txt></Row> : null}
          {extrasMinor > 0 ? <Row style={{ justifyContent: "space-between" }}><Txt size={14} color={colors.muted}>Onaylanan ek işler</Txt><Txt size={14} w={600}>{`+${money(extrasMinor)}`}</Txt></Row> : null}
          <Row style={{ justifyContent: "space-between" }}><Txt w={800}>Toplam</Txt><Txt w={800}>{money(order.total_minor + extrasMinor)}</Txt></Row>
        </Card>

        {order.status === "COMPLETED" ? (
          <Card style={{ gap: 12 }}>
            <Txt w={800}>Deneyimini paylaş</Txt>
            {reviewed ? <Notice tone="success">Değerlendirmen kaydedildi. Teşekkürler!</Notice> : (
              <>
                <Row gap={6}>{[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} yıldız`} accessibilityState={{ selected: rating === n }} onPress={() => setRating(n)} hitSlop={4}>
                    <Icon name="star" size={30} color={n <= rating ? colors.orangeIcon : "#C9C2B8"} />
                  </Pressable>
                ))}</Row>
                <TextInput value={comment} onChangeText={setComment} multiline maxLength={1000} placeholder="Nasıldı? (en az 10 karakter)" placeholderTextColor={colors.muted} accessibilityLabel="Yorum"
                  style={{ minHeight: 80, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 12, fontFamily: fonts[400], fontSize: 15, color: colors.navy, textAlignVertical: "top" }} />
                <Button label="Gönder" size="md" disabled={!rating || comment.trim().length < 10} loading={busy} onPress={() => run(async () => { await sendReview(order.id, rating, comment.trim()); setReviewed(true); })} />
              </>
            )}
          </Card>
        ) : null}

        {error ? <Notice tone="error">{error}</Notice> : null}

        {demo && demoNextLabel(order) ? (
          <Pressable accessibilityRole="button" onPress={() => advanceDemo(order)} style={{ height: 46, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: colors.muted, alignItems: "center", justifyContent: "center" }}>
            <Txt size={14} w={600} color={colors.navy2}>{demoNextLabel(order)}</Txt>
          </Pressable>
        ) : null}

        {canCancel ? <Button label="Siparişi iptal et" variant="secondary" size="md" onPress={cancel} disabled={busy} /> : null}
        {["CONFIRMED", "PROVIDER_ON_THE_WAY", "IN_PROGRESS", "COMPLETED"].includes(order.status) ? (
          <Button label="Destek iste" variant="ghost" size="md" icon="life-buoy" disabled={busy}
            onPress={() => Alert.alert("Destek iste", "Sipariş destek ekibine iletilsin mi?", [{ text: "Vazgeç", style: "cancel" }, { text: "İlet", onPress: () => run(() => setOrderStatus(order.id, "DISPUTED")) }])} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
