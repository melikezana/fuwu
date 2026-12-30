// Sekreter kurallarının denetimi. Çalıştır: node --experimental-strip-types scripts/secretary-check.mjs
// Uygulamada test koşucusu olmadığı için kurallar burada doğrudan sınanır (web'deki musteri-sekreter testleriyle aynı durumlar).
import assert from "node:assert/strict";
import { buildCustomerAgenda, secretaryGreeting, SECRETARY_MAX_NOTES } from "../src/lib/secretary.ts";

// 30 Aralık 2026 Çarşamba 10:00 İstanbul.
const now = Date.parse("2026-12-30T07:00:00Z");
const order = (id, startsAt, patch = {}) => ({ id, service_name: "Musluk montajı", provider_name: "Ahmet Usta", starts_at: startsAt, ends_at: new Date(Date.parse(startsAt) + 3_600_000).toISOString(), status: "CONFIRMED", expires_at: "2026-12-30T07:10:00Z", ...patch });
const agenda = (input) => buildCustomerAgenda({ now, orders: [], extras: [], threads: [], ...input });
const kinds = (input) => agenda(input).notes.map((note) => note.kind);
let count = 0;
const check = (name, run) => { run(); count += 1; console.log(`ok  ${name}`); };

check("bekleyen bir şey yoksa not üretmez", () => {
  assert.deepEqual(agenda({}).notes, []);
  assert.deepEqual(kinds({ orders: [order("a", "2026-12-29T08:00:00Z", { status: "COMPLETED" }), order("b", "2026-12-30T10:00:00Z", { status: "CANCELLED" })] }), []);
});
check("selam İstanbul saatine göre", () => {
  assert.equal(secretaryGreeting(Date.parse("2026-12-30T04:30:00Z")), "Günaydın.");
  assert.equal(secretaryGreeting(Date.parse("2026-12-30T17:00:00Z")), "İyi akşamlar.");
  assert.equal(secretaryGreeting(Date.parse("2026-12-30T23:30:00Z")), "İyi geceler.");
});
check("öncelik sırası ve dört not sınırı", () => {
  const result = agenda({
    orders: [order("suren", "2026-12-30T06:00:00Z", { status: "IN_PROGRESS" }), order("bitti", "2026-12-30T05:00:00Z", { status: "IN_PROGRESS", service_completed_at: "2026-12-30T06:50:00Z" }), order("yolda", "2026-12-30T07:30:00Z", { status: "PROVIDER_ON_THE_WAY" }), order("yarin", "2026-12-31T08:00:00Z")],
    extras: [{ order_id: "suren", extra_minor: 25000 }],
    threads: [{ order_id: "yolda", service_name: "Musluk montajı", other_name: "Ahmet Usta", unread: 1, open: true }],
  });
  assert.deepEqual(result.notes.map((note) => note.kind), ["extra", "confirm", "on_the_way", "message"]);
  assert.equal(result.notes.length, SECRETARY_MAX_NOTES);
  assert.equal(result.hidden, 1);
  assert.match(result.notes[0].text, /250 ₺/);
  assert.match(result.notes[0].text, /Sen onaylamadan ücret eklenmez/);
  assert.deepEqual(result.notes[3].target, { screen: "chat", id: "yolda" });
});
check("bozuk tutar yazılmaz; süren olmayan ya da başkasının önerisi sayılmaz", () => {
  const orders = [order("suren", "2026-12-30T06:00:00Z", { status: "IN_PROGRESS" }), order("bekleyen", "2026-12-31T06:00:00Z")];
  assert.equal(agenda({ orders, extras: [{ order_id: "suren", extra_minor: Number.NaN }] }).notes[0].text, "Ahmet Usta ek iş önerdi. Sen onaylamadan ücret eklenmez.");
  assert.deepEqual(kinds({ orders, extras: [{ order_id: "bekleyen", extra_minor: 100 }, { order_id: "baskasinin", extra_minor: 100 }] }), ["tomorrow"]);
});
check("müşteri onayladıysa 'iş bitti' notu yok", () => {
  assert.deepEqual(kinds({ orders: [order("x", "2026-12-30T05:00:00Z", { status: "IN_PROGRESS", service_completed_at: "2026-12-30T06:50:00Z", customer_confirmed_at: "2026-12-30T06:55:00Z" })] }), []);
});
check("bugünkü randevu ve İstanbul gün sınırı", () => {
  const soon = agenda({ orders: [order("yakin", "2026-12-30T08:30:00Z")] }).notes[0];
  assert.equal(soon.urgent, true); assert.match(soon.text, /Randevuna 1 sa 30 dk kaldı/);
  const later = agenda({ orders: [order("aksam", "2026-12-30T14:00:00Z")] }).notes[0];
  assert.equal(later.urgent, false); assert.match(later.text, /Bugün 17:00'te randevun var/);
  assert.deepEqual(kinds({ orders: [order("gece", "2026-12-30T21:30:00Z")] }), ["tomorrow"]);
});
check("ödeme bekleyen randevu yalnızca süresi dolmadıysa", () => {
  assert.deepEqual(kinds({ orders: [order("tut", "2026-12-31T08:00:00Z", { status: "PENDING_PAYMENT" })] }), ["payment"]);
  assert.deepEqual(kinds({ orders: [order("doldu", "2026-12-31T08:00:00Z", { status: "PENDING_PAYMENT", expires_at: "2026-12-30T06:00:00Z" })] }), []);
  assert.deepEqual(kinds({ orders: [order("yok", "2026-12-31T08:00:00Z", { status: "PENDING_PAYMENT", expires_at: null })] }), []);
});
check("kapalı yazışma ve okunmuş mesaj not üretmez", () => {
  const thread = (id, unread, open = true) => ({ order_id: id, service_name: "Boya", other_name: "Veli Usta", unread, open });
  assert.deepEqual(kinds({ threads: [thread("a", 0), thread("b", 3, false)] }), []);
  assert.deepEqual(kinds({ threads: [thread("a", 1), thread("b", 2)] }), ["message"]);
});
check("usta adı boşsa 'Ustan'; uzun ad kırpılır; bozuk tarih atlanır", () => {
  const note = agenda({ orders: [order("y", "2026-12-30T07:30:00Z", { status: "PROVIDER_ON_THE_WAY", provider_name: "  ", service_name: "A".repeat(300) })] }).notes[0];
  assert.ok(note.text.startsWith("Ustan yola çıktı")); assert.ok(note.text.length < 90);
  assert.deepEqual(kinds({ orders: [{ ...order("bozuk", "2026-12-30T08:00:00Z"), starts_at: "tarih-degil" }] }), []);
});
console.log(`PASS ${count} denetim`);
