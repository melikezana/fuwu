import { isOrderOverdue, serviceActiveStatuses } from "@/lib/commerce/order-state";
import { money } from "@/lib/commerce/display";
import type { SecretaryOrder, SecretaryThread } from "./secretary";

/**
 * "Fuwi'ye sor": usta kendi cümlesiyle sorar, Fuwi ustanın kendi FUWU kayıtlarından cevap verir.
 * Niyet kural tabanlı çözülür (model yok); cevap yalnızca verilen kayıtlardan kurulur, kayıt yoksa bunu söyler.
 * Hiçbir araç veri yazmaz: takvim, teklif ve ekip ataması isteyen cümleler ilgili ekrana yönlendirilir.
 */
export type ProviderQuestion =
  | { tool: "schedule"; day: "today" | "tomorrow" | "all"; district: string | null }
  | { tool: "overdue" }
  | { tool: "earnings_month" }
  | { tool: "cancelled" }
  | { tool: "messages" }
  | { tool: "handoff"; topic: "calendar" | "quote" | "crew" }
  | { tool: "unknown" };

export type AssistantOrder = SecretaryOrder;
export type CompletedOrder = { provider_gross_minor: number; commission_minor: number };
export type CancelledOrder = { id: string; service_name: string; starts_at: string };
export type AssistantData = { now: number; orders?: AssistantOrder[]; completed?: CompletedOrder[]; cancelled?: CancelledOrder[]; threads?: SecretaryThread[] };
export type AssistantAnswer = { text: string; items: { text: string; href: string }[]; link: { href: string; label: string } | null };

export const ASSISTANT_MAX_CHARS = 300;
export const ASSISTANT_MAX_ITEMS = 8;
export const assistantExamples = ["Bugün kaç işim var?", "Geç kalan randevuları göster", "Bu ay ne kadar kazandım?", "İptal edilen işleri listele"];

const zone = "Europe/Istanbul";
const DAY = 24 * 60 * 60_000;
const dayKey = (time: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(time));
const clock = (value: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const dayAndClock = (value: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: zone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const label = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);

/** Türkçe harfleri sadeleştirir; eşleştirme büyük/küçük harf ve şapkadan etkilenmez. */
export function foldTurkish(value: string) {
  return value.toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u")
    .replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** İstanbul saatine göre içinde bulunulan ayın başlangıcı (UTC anı). Türkiye yıl boyu UTC+3'tür. */
export function monthStartIstanbul(now: number) {
  const [year, month] = dayKey(now).split("-");
  return Date.parse(`${year}-${month}-01T00:00:00+03:00`);
}

export function detectProviderQuestion(input: string): ProviderQuestion {
  const text = foldTurkish(input.slice(0, ASSISTANT_MAX_CHARS));
  if (!text) return { tool: "unknown" };
  // Değişiklik isteyen cümleler önce yakalanır: Fuwi bunları ustanın yerine yapmaz, doğru ekranı gösterir.
  if (/\b(cirag|ciragi|kalfa|ekib|ekipten)\w*/.test(text) && /\b(ata|gonder|yolla|ver)\w*/.test(text)) return { tool: "handoff", topic: "crew" };
  if (/\bteklif\w*/.test(text)) return { tool: "handoff", topic: "quote" };
  if (/\b(bosum|musaitim|musait degilim|izinliyim|izin al|calismiyorum|calismayacagim|kapaliyim|tatildeyim|saatimi degistir)\b/.test(text)) return { tool: "handoff", topic: "calendar" };
  if (/\b(kazan\w*|hak edis\w*|ciro\w*|gelir\w*|ne kadar para)\b/.test(text)) return { tool: "earnings_month" };
  if (/\biptal\w*/.test(text)) return { tool: "cancelled" };
  if (/\b(gec kalan|gec kaldi\w*|gecik\w*)\b/.test(text)) return { tool: "overdue" };
  if (/\b(mesaj\w*|yazan\w*|cevap bekle\w*)\b/.test(text)) return { tool: "messages" };
  if (/\b(is|isim|isler\w*|randevu\w*|program\w*|takvim\w*|ne var)\b/.test(text)) {
    const district = text.match(/\b([a-z]{3,})'?(?:deki|daki|teki|taki)\b/)?.[1] ?? null;
    return { tool: "schedule", day: /\byarin\w*/.test(text) ? "tomorrow" : /\bbugun\w*/.test(text) ? "today" : "all", district };
  }
  return { tool: "unknown" };
}

const active = (orders: AssistantOrder[]) => orders
  .filter(order => serviceActiveStatuses.includes(order.status) && Number.isFinite(Date.parse(order.starts_at)))
  .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
const orderItems = (orders: AssistantOrder[], withDay: boolean) => orders.slice(0, ASSISTANT_MAX_ITEMS).map(order => ({
  text: `${withDay ? dayAndClock(order.starts_at) : clock(order.starts_at)} · ${label(order.service_name, 60)} · ${label(order.district_name, 40)}`,
  href: `/orders/${order.id}`,
}));
const more = (total: number) => (total > ASSISTANT_MAX_ITEMS ? ` İlk ${ASSISTANT_MAX_ITEMS} tanesini gösteriyorum.` : "");

export function answerProviderQuestion(question: ProviderQuestion, data: AssistantData): AssistantAnswer {
  const { now } = data;
  switch (question.tool) {
    case "schedule": {
      let list = active(data.orders ?? []).filter(order => !isOrderOverdue(order, now));
      const when = question.day === "today" ? "Bugün" : question.day === "tomorrow" ? "Yarın" : "Önünde";
      if (question.day !== "all") {
        const key = dayKey(question.day === "today" ? now : now + DAY);
        list = list.filter(order => dayKey(Date.parse(order.starts_at)) === key);
      }
      let place = "";
      if (question.district) {
        const wanted = question.district;
        const match = list.find(order => foldTurkish(order.district_name).includes(wanted));
        list = list.filter(order => foldTurkish(order.district_name).includes(wanted));
        place = match ? `${label(match.district_name, 40)} ilçesinde ` : "bu ilçede ";
      }
      if (!list.length) return { text: `${when} ${place}kayıtlı randevun yok.`, items: [], link: { href: "/provider-dashboard/calendar", label: "Takvimi aç" } };
      return { text: `${when} ${place}${list.length} işin var, saat sırasıyla:${more(list.length)}`, items: orderItems(list, question.day === "all"), link: { href: "/provider-dashboard/orders", label: "Tüm siparişler" } };
    }
    case "overdue": {
      const list = active(data.orders ?? []).filter(order => isOrderOverdue(order, now));
      if (!list.length) return { text: "Bitiş saati geçmiş açık işin yok.", items: [], link: null };
      return { text: `${list.length} işinin bitiş saati geçti. Bitenleri teslim koduyla kapat:${more(list.length)}`, items: orderItems(list, true), link: { href: "/provider-dashboard/orders?view=overdue", label: "Geciken işler" } };
    }
    case "earnings_month": {
      const rows = (data.completed ?? []).filter(row => Number.isSafeInteger(row.provider_gross_minor) && Number.isSafeInteger(row.commission_minor) && row.provider_gross_minor >= 0 && row.commission_minor >= 0);
      const link = { href: "/provider-dashboard/earnings", label: "Kazanç ayrıntısı" };
      if (!rows.length) return { text: "Bu ay tamamlanan işin yok; kazanç kaydın da yok.", items: [], link };
      const gross = rows.reduce((sum, row) => sum + row.provider_gross_minor, 0);
      const commission = rows.reduce((sum, row) => sum + row.commission_minor, 0);
      return { text: `Bu ay ${rows.length} iş tamamladın. Brüt hak edişin ${money(gross)}; FUWU komisyonu ${money(commission)} bundan ayrı tutuldu. Kesinleşen ödeme için kazanç sayfasına bak.`, items: [], link };
    }
    case "cancelled": {
      const list = [...(data.cancelled ?? [])].filter(order => Number.isFinite(Date.parse(order.starts_at))).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
      if (!list.length) return { text: "Son 30 günde iptal edilen işin yok.", items: [], link: null };
      return {
        text: `Son 30 günde ${list.length} işin iptal edildi:${more(list.length)}`,
        items: list.slice(0, ASSISTANT_MAX_ITEMS).map(order => ({ text: `${dayAndClock(order.starts_at)} · ${label(order.service_name, 60)}`, href: `/orders/${order.id}` })),
        link: { href: "/provider-dashboard/orders", label: "Tüm siparişler" },
      };
    }
    case "messages": {
      const list = (data.threads ?? []).filter(thread => thread.open && thread.unread > 0);
      if (!list.length) return { text: "Cevap bekleyen müşterin yok.", items: [], link: { href: "/provider-dashboard/messages", label: "Mesajları aç" } };
      return {
        text: `${list.length} müşterin cevap bekliyor:${more(list.length)}`,
        items: list.slice(0, ASSISTANT_MAX_ITEMS).map(thread => ({ text: `${label(thread.other_name, 40) || "Müşterin"} · ${label(thread.service_name, 60)}`, href: `/orders/${thread.order_id}#order-chat` })),
        link: { href: "/provider-dashboard/messages", label: "Mesajları aç" },
      };
    }
    case "handoff":
      if (question.topic === "calendar") return { text: "Takvimini senin yerine değiştirmiyorum. Boş ya da kapalı olduğun saatleri Takvim ekranından girersen müşteriler yalnızca uygun saatleri görür.", items: [], link: { href: "/provider-dashboard/calendar", label: "Takvimi düzenle" } };
      if (question.topic === "crew") return { text: "Atamayı senin yerine yapmıyorum. Sipariş sayfasındaki \"Bu işe kim gidecek?\" bölümünden ekip üyeni seçebilirsin; müşteri gelecek kişinin adını görür.", items: [], link: { href: "/provider-dashboard/orders", label: "Siparişleri aç" } };
      return { text: "Teklif taslağı henüz hazırlayamıyorum. İş sırasında çıkan ek işi sipariş sayfasındaki ek iş bölümünden müşterinin onayına gönderebilirsin.", items: [], link: { href: "/provider-dashboard/orders", label: "Siparişleri aç" } };
    default:
      return { text: `Bunu anlayamadım. Şunları sorabilirsin: ${assistantExamples.join(" · ")}`, items: [], link: null };
  }
}
