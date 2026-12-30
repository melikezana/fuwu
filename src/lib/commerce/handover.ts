import type { CommerceOrder } from "./types";

/**
 * Teslim kaydı: iş bitince iki tarafın da gördüğü tek ve aynı özet. Sonradan çıkan "siz geldiniz, bozdunuz"
 * ya da "müşteri onaylamadı" tartışmasında kim, neyi, ne zaman yaptı sorusunun cevabı tek ekranda durur.
 * Yeni veri toplamaz; siparişte zaten kayıtlı zamanları, ustanın notunu ve fotoğraf sayısını bir araya getirir.
 * Kayıt bir kanıt özetidir; müşterinin yasal haklarını sınırlamaz ve sınırladığını söylemez.
 */
export type HandoverInput = {
  order: Pick<CommerceOrder, "id" | "arrival_verified_at" | "service_completed_at" | "customer_confirmed_at">;
  note: string | null;
  startPhotos: number;
  finishPhotos: number;
  consentGiven: boolean;
  isProvider: boolean;
};
export type HandoverLine = { label: string; value: string; missing: boolean };
export type HandoverRecord = { code: string; confirmed: boolean; lines: HandoverLine[]; hint: string | null };

const when = (value: string | null | undefined) => {
  const time = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(time)) : null;
};
const count = (value: number) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

export function buildHandoverRecord(input: HandoverInput): HandoverRecord | null {
  const finished = when(input.order.service_completed_at);
  if (!finished) return null;
  const arrived = when(input.order.arrival_verified_at);
  const confirmed = when(input.order.customer_confirmed_at);
  const start = count(input.startPhotos), finish = count(input.finishPhotos);
  const note = (input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  const photos = !input.consentGiven ? "Müşteri fotoğraf izni vermedi" : start + finish === 0 ? "Fotoğraf çekilmedi" : `${start} başlangıç, ${finish} bitiş`;
  const lines: HandoverLine[] = [
    { label: "Usta kapıda doğrulandı", value: arrived ?? "Kayıt yok", missing: !arrived },
    { label: "Usta işi bitirdi", value: finished, missing: false },
    { label: "Yapılan iş", value: note || "Usta not yazmadı", missing: !note },
    { label: "Fotoğraf", value: photos, missing: !input.consentGiven || finish === 0 },
    { label: "Müşteri onayı", value: confirmed ? `${confirmed} · işi kontrol edip onayladı` : "Bekleniyor", missing: !confirmed },
  ];
  // Ustaya tek satır: eksik kanıt şimdi tamamlanabiliyorsa söyle. Müşteri onayladıktan sonra ekleme yapılamaz.
  const hint = input.isProvider && !confirmed && (!note || (input.consentGiven && finish === 0))
    ? "Not ve bitiş fotoğrafı, sonradan çıkan itirazda senin kanıtındır. Müşteri onaylamadan ekle."
    : null;
  return { code: input.order.id.slice(0, 8).toUpperCase(), confirmed: Boolean(confirmed), lines, hint };
}
