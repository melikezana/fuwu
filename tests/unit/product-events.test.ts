import { describe, expect, it } from "vitest";
import { CLIENT_PRODUCT_EVENTS, isProductEvent, PRODUCT_EVENTS } from "@/services/analytics/product-events";
import { parseFounderMetrics } from "@/services/admin/founder-metrics";

// Ürün analitiği: standart olay adları, istemciden yalnızca huni olayları; kurucu metrikleri bozuk veriyi reddeder.
describe("ürün olayları ve kurucu metrikleri", () => {
  it("direktifteki 14 standart olay adını tanır, başka adı kabul etmez", () => {
    expect(PRODUCT_EVENTS).toHaveLength(14);
    expect(isProductEvent("booking_confirmed")).toBe(true);
    expect(isProductEvent("password_typed")).toBe(false);
    expect(isProductEvent(42)).toBe(false);
  });

  it("sipariş ve para olayları istemciden yazılamaz", () => {
    for (const event of ["booking_confirmed", "service_completed", "price_change_approved", "booking_cancelled", "signup_completed"]) expect(CLIENT_PRODUCT_EVENTS).not.toContain(event);
    expect(CLIENT_PRODUCT_EVENTS).toContain("booking_started");
  });

  it("kurucu metrikleri: geçerli yanıt geçer, eksik ya da uydurma alan reddedilir", () => {
    const ok = { version: 1, days: 30,
      users: { customers_registered: 0, providers_registered: 0, providers_verified: 0, customers_active: 0, providers_active: 0 },
      funnel: { events_daily: [], events: {}, bookings_started: 0, bookings_confirmed: 0, services_completed: 0, cancelled: 0, disputed: 0, repeat_customers: 0, completed_customers: 0 },
      demand: { by_district: [], by_service: [], ai_demand: [] },
      money: { gmv_minor: 0, commission_minor: 0, processor_fee_minor: 0, pay_at_door_share: 0, contribution_per_order_minor: null, ai_cost_minor: null, ad_spend_minor: null, cac_minor: null },
      timing: { avg_minutes_to_confirm: null, avg_minutes_departure_to_start: null } };
    expect(parseFounderMetrics(ok)?.days).toBe(30);
    expect(parseFounderMetrics({ ...ok, money: { ...ok.money, gmv_minor: -5 } })).toBeNull();
    // Katkı negatif olabilir (komisyon %0, işlemci ücreti var): panel kaybolmaz.
    expect(parseFounderMetrics({ ...ok, money: { ...ok.money, contribution_per_order_minor: -250 } })?.money.contribution_per_order_minor).toBe(-250);
    expect(parseFounderMetrics({ ...ok, version: 2 })).toBeNull();
    expect(parseFounderMetrics(null)).toBeNull();
  });
});
