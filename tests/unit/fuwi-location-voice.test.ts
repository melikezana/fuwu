import { describe, expect, it } from "vitest";
import { rankMatches } from "@/lib/ai/assistant-match";
import { inWindow, latestTimePreference, parseTimePreference, timeWindow } from "@/lib/ai/time-preference";
import { distanceIn, voiceCommand } from "@/lib/fuwi/i18n";
import { DISTRICT_CENTERS, districtFromNames, distanceLabel, foldPlace, inIstanbul, nearestDistrictSlug, travelMinutes } from "@/lib/geo/istanbul";
import type { CatalogService, PublicOffer } from "@/lib/commerce/types";

const NOW = Date.parse("2026-12-06T09:00:00+03:00");

describe("İstanbul konum yardımcıları", () => {
  it("39 ilçenin hepsinin merkezi var ve adlar slug'a katlanır", () => {
    expect(Object.keys(DISTRICT_CENTERS)).toHaveLength(39);
    expect(foldPlace("Kadıköy")).toBe("kadikoy");
    expect(foldPlace("Şişli")).toBe("sisli");
    expect(foldPlace("Eyüpsultan")).toBe("eyupsultan");
    expect(foldPlace("Çatalca")).toBe("catalca");
  });

  it("GPS noktasından ilçe, İstanbul dışında null", () => {
    expect(nearestDistrictSlug({ lat: 40.9903, lng: 29.0290 })).toBe("kadikoy");
    expect(nearestDistrictSlug({ lat: 41.0369, lng: 28.9850 })).toBe("beyoglu");
    expect(nearestDistrictSlug({ lat: 41.0255, lng: 29.0153 })).toBe("uskudar");
    expect(nearestDistrictSlug({ lat: 39.92, lng: 32.85 })).toBeNull();
    expect(inIstanbul({ lat: 48.85, lng: 2.35 })).toBe(false);
  });

  it("adres çözümleyici adlarından ilçe (eski adlar dahil)", () => {
    expect(districtFromNames([null, "Kadıköy", "İstanbul"])).toBe("kadikoy");
    expect(districtFromNames(["Eyüp"])).toBe("eyupsultan");
    expect(districtFromNames(["Caferağa", "Moda"])).toBeNull();
  });

  it("uzaklık ve yol süresi metni", () => {
    expect(distanceLabel(320)).toBe("300 m");
    expect(distanceLabel(1240)).toBe("1,2 km");
    expect(travelMinutes(1200)).toBe(5);
    expect(distanceIn("tr", 1240)).toBe("1,2 km · ~5 dk");
    expect(distanceIn("en", 1240, true)).toBe("~1.2 km · ~5 min");
    expect(distanceIn("ru", 640)).toBe("650 м · ~3 мин");
  });
});

describe("Zaman tercihi", () => {
  it("dört dilde gün, gün dilimi ve saat", () => {
    expect(parseTimePreference("yarın akşam gelebilir mi")).toEqual({ dayOffset: 1, part: "evening", hour: null, asap: false });
    expect(parseTimePreference("bugün saat 5'te")).toMatchObject({ dayOffset: 0, hour: 17 });
    expect(parseTimePreference("tomorrow morning please")).toMatchObject({ dayOffset: 1, part: "morning" });
    expect(parseTimePreference("завтра вечером")).toMatchObject({ dayOffset: 1, part: "evening" });
    expect(parseTimePreference("غدا صباحا")).toMatchObject({ dayOffset: 1, part: "morning" });
    expect(parseTimePreference("hemen gelsin")).toMatchObject({ asap: true });
    expect(parseTimePreference("lavabo akıtıyor")).toBeNull();
  });

  it("en son söylenen tercih geçerli; 'hemen' en yakın saat demek", () => {
    expect(latestTimePreference(["yarın sabah", "lavabo akıtıyor"])).toMatchObject({ dayOffset: 1, part: "morning" });
    expect(latestTimePreference(["yarın sabah", "aslında bugün akşam"])).toMatchObject({ dayOffset: 0, part: "evening" });
    expect(timeWindow(parseTimePreference("hemen"))).toBeNull();
    expect(timeWindow(parseTimePreference("yarın akşam"))).toEqual({ days: [1], fromHour: 17, toHour: 22 });
  });

  it("saat aralık kontrolü İstanbul saatine göre", () => {
    const window = { days: [1], fromHour: 17, toHour: 22 };
    const offset = (iso: string) => (iso.startsWith("2026-12-07") ? 1 : 0);
    expect(inWindow("2026-12-07T18:00:00+03:00", window, offset)).toBe(true);
    expect(inWindow("2026-12-07T10:00:00+03:00", window, offset)).toBe(false);
    expect(inWindow("2026-12-06T18:00:00+03:00", window, offset)).toBe(false);
  });
});

describe("Sıralama: yakınlık ve istenen saat", () => {
  const service = { id: "s1", name: "Musluk montajı", slug: "musluk-montaji" } as CatalogService;
  const offer = (id: string, provider: string, price: number, rating: number | null = null) =>
    ({ id, provider_id: provider, provider_name: `Usta ${provider}`, price_minor: price, customer_price_minor: price, duration_minutes: 60, rating, review_count: rating ? 10 : 0, variant_id: null, variant_name: null, profile_image_url: null, district_ids: ["d1"], service_id: "s1" }) as unknown as PublicOffer;
  const slot = (iso: string, inWindow?: boolean) => ({ starts_at: iso, ends_at: iso, inWindow });

  it("konum biliniyorsa yakın usta öne çıkar ve 'En yakın' gerekçesi alır", () => {
    const candidates = [
      { offer: offer("o1", "far", 60000), service, slot: slot("2026-12-06T12:00:00+03:00") },
      { offer: offer("o2", "near", 60000), service, slot: slot("2026-12-06T12:00:00+03:00") },
    ];
    const distances = new Map([["far", { meters: 14000, approx: false }], ["near", { meters: 900, approx: false }]]);
    const ranked = rankMatches(candidates, "d1", NOW, 3, distances);
    expect(ranked[0].providerId).toBe("near");
    expect(ranked[0].reasons).toContain("En yakın");
    expect(ranked[0].distance).toEqual({ meters: 900, approx: false });
    expect(ranked[1].distance).toEqual({ meters: 14000, approx: false });
  });

  it("konum yoksa uzaklık boş, eski puanlama değişmez", () => {
    const ranked = rankMatches([{ offer: offer("o1", "a", 50000), service, slot: slot("2026-12-06T12:00:00+03:00") }], "d1", NOW);
    expect(ranked[0].distance).toBeNull();
    expect(ranked[0].inWindow).toBeNull();
  });

  it("istenen aralıkta saati olan usta, daha erken ama aralık dışı ustanın önüne geçer", () => {
    const candidates = [
      { offer: offer("o1", "early", 50000), service, slot: slot("2026-12-06T10:00:00+03:00", false) },
      { offer: offer("o2", "evening", 60000), service, slot: slot("2026-12-07T18:00:00+03:00", true) },
    ];
    const ranked = rankMatches(candidates, "d1", NOW);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].providerId).toBe("evening");
    expect(ranked[0].inWindow).toBe(true);
  });
});

describe("Sesli komutlar", () => {
  it("kısa cevapları her dilde komuta çevirir", () => {
    expect(voiceCommand("Onayla", ["confirm", "change"])).toBe("confirm");
    expect(voiceCommand("evet tamam", ["confirm"])).toBe("confirm");
    expect(voiceCommand("başka saat", ["confirm", "change", "more"])).toBe("change");
    expect(voiceCommand("diğer seçenekler", ["confirm", "change", "more"])).toBe("more");
    expect(voiceCommand("yes", ["confirm"])).toBe("confirm");
    expect(voiceCommand("да", ["confirm"])).toBe("confirm");
    expect(voiceCommand("نعم", ["confirm"])).toBe("confirm");
    expect(voiceCommand("konumumu kullan", ["locate", "confirm"])).toBe("locate");
  });

  it("uzun cümleler ve içinde geçen sözcükler komut sayılmaz", () => {
    expect(voiceCommand("evet ama lavabonun altı da ıslak ve koku var", ["confirm"])).toBeNull();
    expect(voiceCommand("когда придёт мастер", ["confirm"])).toBeNull();
    expect(voiceCommand("tamamen bozuldu", ["confirm"])).toBeNull();
  });
});
