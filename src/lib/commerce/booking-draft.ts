import { persistSessionFormDraft } from "@/lib/hooks/useSessionFormDraft";

/**
 * Sipariş sayfasının sekme içi taslak anahtarı. Hem sipariş sayfası hem Fuwi (konuşarak sipariş) aynı anahtarı kullanır:
 * Fuwi sohbette toplanan adres, not ve ödeme tercihini taslağa yazar; sipariş sayfası açılınca son adımda hazır gelir.
 * Kişisel bilgi adres çubuğuna (URL) hiç yazılmaz; yalnızca bu sekmenin oturum belleğinde 30 dakika durur.
 */
export const ISO_SLOT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
export const BOOKING_NOTE_LIMIT = 500;

export type BookingDraftScope = { provider?: string | null; variant?: string | null; district?: string | null; rebook?: string | null; slot?: string | null };

export function presetSlotOf(scope: BookingDraftScope) {
  return scope.slot && ISO_SLOT.test(scope.slot) && scope.provider && scope.district ? scope.slot : "";
}

export function bookingDraftKey(slug: string, scope: BookingDraftScope) {
  return `fuwu:commerce:${slug}:${scope.provider || ""}:${scope.variant || ""}:${scope.district || ""}:${scope.rebook || ""}:${presetSlotOf(scope)}`;
}

/** /services/{slug}?provider=…&district=…&variant=…&slot=… bağlantısından taslak anahtarı. */
export function bookingDraftKeyFromHref(href: string) {
  const url = new URL(href, "https://www.fuwu.com.tr");
  const match = /^\/services\/([^/]+)$/.exec(url.pathname);
  if (!match) return null;
  const q = url.searchParams;
  return bookingDraftKey(decodeURIComponent(match[1]), { provider: q.get("provider"), variant: q.get("variant"), district: q.get("district"), rebook: q.get("rebook"), slot: q.get("slot") });
}

/** Adres/telefon/e-posta gibi iletişim bilgisini nottan çıkarır (ustaya yalnızca iş anlatımı gider). */
export function stripContact(text: string) {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "")
    .replace(/(\+?\d[\d\s().-]{8,}\d)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export type ConversationalOrder = { address: string; note: string; paymentMethod: "CARD" | "PAY_AT_DOOR" };

/** Fuwi'nin topladığı bilgileri sipariş sayfasının taslağına yazar. Adres geçerliyse doğrudan onay adımı açılır. */
export function saveConversationalOrder(bookingHref: string, order: ConversationalOrder) {
  const key = bookingDraftKeyFromHref(bookingHref);
  if (!key) return false;
  const address = order.address.replace(/\s+/g, " ").trim().slice(0, 1000);
  const note = stripContact(order.note).slice(0, BOOKING_NOTE_LIMIT);
  try {
    persistSessionFormDraft(key, { address, note, paymentMethod: order.paymentMethod, stage: address.length >= 10 ? "3" : "2" });
    return true;
  } catch { return false; }
}
