import { money, orderLabels, slotTime } from "@/lib/commerce/display";
import type { CommerceOrder } from "@/lib/commerce/types";
import { ASSISTANT_MAX_ITEMS, type AssistantAnswer } from "@/lib/providers/assistant";
import { foldTurkish } from "@/lib/providers/fold";
import { dayKeyIstanbul, dayLabel, shiftDay } from "@/lib/providers/time-off";

/**
 * Müşterinin "Fuwi'ye sor" kutusu: müşteri kendi cümlesiyle sorar, Fuwi müşterinin kendi siparişlerinden cevaplar.
 * Ustanın asistanından ayrıdır. Kural tabanlıdır: model çağırmaz, veri yazmaz. Cevap yalnızca verilen kayıttan
 * kurulur; kayıt yoksa bunu söyler. Olmayan randevu, varış saati ya da tutar üretmez.
 * İptal, saat değişikliği ve şikâyet burada yapılmaz; müşteri ilgili ekrana yönlendirilir.
 */
export type CustomerQuestion = { tool: "when" | "status" | "price" | "change" | "problem" | "find" | "unknown" };
export type AskOrder = Pick<CommerceOrder, "id" | "service_name" | "provider_name" | "starts_at" | "status" | "total_minor">;
export type CustomerAskData = { now: number; orders: AskOrder[] };

export const customerExamples = ["Ustam ne zaman gelir?", "Siparişim ne durumda?", "Ne kadar ödeyeceğim?", "Saati değiştirmek istiyorum"];

const label = (value: string | null | undefined, max: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function detectCustomerQuestion(input: string): CustomerQuestion {
  const text = foldTurkish(input);
  // Sıra önemli: "randevuyu iptal et" içinde "randevu" geçer ama iş değişikliktir.
  if (/\b(iptal\w*|vazgec\w*|ertele\w*|degistir\w*|baska (gun|saat)\w*)\b/.test(text)) return { tool: "change" };
  if (/\b(sorun\w*|sikayet\w*|memnun degil\w*|gelmedi|gec kaldi|hasar\w*|kirdi|destek\w*|itiraz\w*)\b/.test(text)) return { tool: "problem" };
  if (/\b(ne kadar|kac (lira|tl|para)|ucret\w*|fiyat\w*|tutar\w*|odeyecegim|odeme\w*|borc\w*)\b/.test(text)) return { tool: "price" };
  if (/\b(ne zaman|kacta|saat kac\w*|randevu\w*|gelecek|gelir|geliyor|yolda)\b/.test(text)) return { tool: "when" };
  if (/\b(durum\w*|nerede|siparis\w*|islerim)\b/.test(text)) return { tool: "status" };
  if (/\b(usta\w*|bul|lazim|ariza\w*|bozuldu|tamir\w*|temizlik|montaj\w*|damlat\w*|tikandi)\b/.test(text)) return { tool: "find" };
  return { tool: "unknown" };
}

function when(iso: string, now: number) {
  const today = dayKeyIstanbul(now);
  const key = dayKeyIstanbul(Date.parse(iso));
  const day = key === today ? "bugün" : key === shiftDay(today, 1) ? "yarın" : dayLabel(key);
  return `${day} ${slotTime(iso)}`;
}

const none: AssistantAnswer = { text: "Süren siparişin yok.", items: [], link: { href: "/services", label: "Hizmet seç" } };

export function answerCustomerQuestion(question: CustomerQuestion, data: CustomerAskData): AssistantAnswer {
  const orders = data.orders.filter(order => Number.isFinite(Date.parse(order.starts_at))).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const line = (order: AskOrder, tail: string) => ({ text: `${label(order.service_name, 50)} · ${tail}`, href: `/orders/${order.id}` });
  const more = orders.length > ASSISTANT_MAX_ITEMS ? ` İlk ${ASSISTANT_MAX_ITEMS} tanesi:` : "";
  switch (question.tool) {
    case "when": {
      const road = orders.find(order => order.status === "PROVIDER_ON_THE_WAY");
      if (road) return { text: `${label(road.provider_name, 40) || "Ustan"} yolda.`, items: [], link: { href: `/order-tracking/${road.id}`, label: "Canlı takip" } };
      const next = orders.find(order => order.status === "CONFIRMED" && Date.parse(order.starts_at) >= data.now - 60 * 60_000);
      if (!next) return orders.length ? { text: "Yaklaşan randevun yok.", items: orders.slice(0, ASSISTANT_MAX_ITEMS).map(order => line(order, orderLabels[order.status])), link: null } : none;
      return { text: `${label(next.provider_name, 40) || "Ustan"} ${when(next.starts_at, data.now)} gelecek (${label(next.service_name, 50)}).`, items: [], link: { href: `/orders/${next.id}`, label: "Siparişi aç" } };
    }
    case "status":
      if (!orders.length) return none;
      return { text: orders.length === 1 ? "1 süren siparişin var:" : `${orders.length} süren siparişin var:${more}`, items: orders.slice(0, ASSISTANT_MAX_ITEMS).map(order => line(order, orderLabels[order.status])), link: null };
    case "price": {
      const priced = orders.filter(order => Number.isSafeInteger(order.total_minor) && order.total_minor > 0);
      if (!priced.length) return none;
      return { text: "Sipariş tutarın. Ek iş çıkarsa sen onaylamadan eklenmez.", items: priced.slice(0, ASSISTANT_MAX_ITEMS).map(order => line(order, money(order.total_minor))), link: null };
    }
    case "change":
      if (!orders.length) return none;
      return orders.length === 1
        ? { text: "İptal ve saat değişikliği sipariş ekranında. Ben senin yerine değiştirmem.", items: [], link: { href: `/orders/${orders[0].id}`, label: "Siparişi aç" } }
        : { text: "Hangi sipariş? Seç, iptal ve saat değişikliği o ekranda.", items: orders.slice(0, ASSISTANT_MAX_ITEMS).map(order => line(order, when(order.starts_at, data.now))), link: null };
    case "problem":
      if (orders.length === 1) return { text: "Önce ustana yaz. Çözülmezse aynı ekrandan destek iste; FUWU muhatabın.", items: [], link: { href: `/orders/${orders[0].id}#order-chat`, label: "Siparişi aç" } };
      return { text: "Sorunu sipariş ekranından bildir; FUWU muhatabın.", items: orders.slice(0, ASSISTANT_MAX_ITEMS).map(order => line(order, orderLabels[order.status])), link: { href: "/account?view=history", label: "Geçmiş siparişler" } };
    case "find":
      return { text: "Yeni iş için ana sayfada ne lazım olduğunu yaz, ustayı ben bulurum.", items: [], link: { href: "/", label: "Ana sayfaya git" } };
    default:
      return { text: `Bunu anlayamadım. Şunları sorabilirsin: ${customerExamples.join(" · ")}`, items: [], link: null };
  }
}
