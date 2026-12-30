import { describe, expect, it } from "vitest";
import { buildHandoverRecord, type HandoverInput } from "@/lib/commerce/handover";

const order = { id: "0a1b2c3d-0000-4000-8000-000000000001", arrival_verified_at: "2026-12-30T07:00:00Z", service_completed_at: "2026-12-30T08:30:00Z", customer_confirmed_at: null as string | null };
const input = (patch: Partial<HandoverInput> = {}): HandoverInput => ({ order, note: "Batarya değişti, sızıntı testi yapıldı", startPhotos: 2, finishPhotos: 2, consentGiven: true, isProvider: false, ...patch });
const value = (record: ReturnType<typeof buildHandoverRecord>, label: string) => record?.lines.find(line => line.label === label)?.value;

describe("teslim kaydı", () => {
  it("usta işi bitirmeden kayıt oluşmaz", () => {
    expect(buildHandoverRecord(input({ order: { ...order, service_completed_at: null } }))).toBeNull();
    expect(buildHandoverRecord(input({ order: { ...order, service_completed_at: "tarih-degil" } }))).toBeNull();
  });
  it("iki tarafa aynı satırları, İstanbul saatiyle gösterir", () => {
    const customer = buildHandoverRecord(input());
    const provider = buildHandoverRecord(input({ isProvider: true }));
    expect(customer?.lines).toEqual(provider?.lines);
    expect(customer?.code).toBe("0A1B2C3D");
    expect(value(customer, "Usta kapıda doğrulandı")).toBe("30 Aralık 10:00");
    expect(value(customer, "Usta işi bitirdi")).toBe("30 Aralık 11:30");
    expect(value(customer, "Yapılan iş")).toBe("Batarya değişti, sızıntı testi yapıldı");
    expect(value(customer, "Fotoğraf")).toBe("2 başlangıç, 2 bitiş");
    expect(value(customer, "Müşteri onayı")).toBe("Bekleniyor");
    expect(customer?.confirmed).toBe(false);
  });
  it("müşteri onayı zamanla ve açık ifadeyle yazılır", () => {
    const record = buildHandoverRecord(input({ order: { ...order, customer_confirmed_at: "2026-12-30T08:40:00Z" } }));
    expect(value(record, "Müşteri onayı")).toBe("30 Aralık 11:40 · işi kontrol edip onayladı");
    expect(record?.confirmed).toBe(true);
  });
  it("eksik kanıtı uydurmaz, eksik diye işaretler", () => {
    const record = buildHandoverRecord(input({ order: { ...order, arrival_verified_at: null }, note: "   ", startPhotos: 0, finishPhotos: 0 }));
    expect(value(record, "Usta kapıda doğrulandı")).toBe("Kayıt yok");
    expect(value(record, "Yapılan iş")).toBe("Usta not yazmadı");
    expect(value(record, "Fotoğraf")).toBe("Fotoğraf çekilmedi");
    expect(record?.lines.filter(line => line.missing).map(line => line.label)).toEqual(["Usta kapıda doğrulandı", "Yapılan iş", "Fotoğraf", "Müşteri onayı"]);
    expect(value(buildHandoverRecord(input({ consentGiven: false, startPhotos: 2, finishPhotos: 2 })), "Fotoğraf")).toBe("Müşteri fotoğraf izni vermedi");
    expect(value(buildHandoverRecord(input({ startPhotos: Number.NaN, finishPhotos: -3 })), "Fotoğraf")).toBe("Fotoğraf çekilmedi");
  });
  it("ustaya eksik kanıtı yalnızca müşteri onaylamadan ve tamamlanabiliyorsa hatırlatır", () => {
    expect(buildHandoverRecord(input({ isProvider: true, note: null }))?.hint).toContain("senin kanıtındır");
    expect(buildHandoverRecord(input({ isProvider: true, finishPhotos: 0 }))?.hint).toContain("senin kanıtındır");
    expect(buildHandoverRecord(input({ isProvider: true }))?.hint).toBeNull();
    expect(buildHandoverRecord(input({ isProvider: false, note: null }))?.hint).toBeNull();
    expect(buildHandoverRecord(input({ isProvider: true, note: null, order: { ...order, customer_confirmed_at: "2026-12-30T08:40:00Z" } }))?.hint).toBeNull();
    // İzin yoksa fotoğraf istenemez; not varsa hatırlatma çıkmaz.
    expect(buildHandoverRecord(input({ isProvider: true, consentGiven: false, finishPhotos: 0 }))?.hint).toBeNull();
  });
  it("müşterinin haklarını sınırlayan bir ifade içermez", () => {
    const text = JSON.stringify(buildHandoverRecord(input({ order: { ...order, customer_confirmed_at: "2026-12-30T08:40:00Z" } })));
    expect(text).not.toMatch(/itiraz edemez|hak talep edemez|şikâyet edemez|feragat/);
  });
});
