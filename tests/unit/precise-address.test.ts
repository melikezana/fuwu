import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/security/apiRateLimit", () => ({ checkApiRateLimit: vi.fn().mockResolvedValue({ allowed: true }), getApiRateLimitHeaders: vi.fn(() => ({})) }));
import { GET } from "@/app/api/geo/reverse/route";
import { composeAddress } from "@/lib/commerce/address";

// "Konumumu kullan" sipariş adresinde bina düzeyinde: cadde, numara ve site adı gelir; Fuwi'deki ilçe bulma mahalle düzeyinde kalır.
const nominatim = { name: "Moda Konakları", addresstype: "building", address: { road: "Moda Caddesi", house_number: "12", neighbourhood: "Caferağa Mahallesi", town: "Kadıköy", city: "İstanbul" } };
const call = (query: string) => GET(new NextRequest(`https://www.fuwu.com.tr/api/geo/reverse?${query}`));

describe("kesin adres", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("precise=1 ile cadde, bina no ve site adı döner; nokta ~1 m hassasiyetle sorulur", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(nominatim), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const body = await (await call("lat=40.987654321&lng=29.026543219&precise=1")).json();
    expect(body).toMatchObject({ district: "kadikoy", line: "Caferağa Mah., Moda Caddesi No: 12", building: "Moda Konakları", precise: true });
    expect(String(fetchMock.mock.calls[0][0])).toContain("lat=40.98765&lon=29.02654");
    expect(String(fetchMock.mock.calls[0][0])).toContain("zoom=18");
  });

  it("varsayılan istek mahalle düzeyinde kalır (numara yok, nokta yuvarlanır)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(nominatim), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const body = await (await call("lat=40.987654&lng=29.026543")).json();
    expect(body.line).toBe("Caferağa Mah., Moda Caddesi");
    expect(body.building).toBeUndefined();
    expect(String(fetchMock.mock.calls[0][0])).toContain("lat=40.988&lon=29.027");
  });

  it("adres parçaları tek okunur satıra döner, site adı tekrar edilmez", () => {
    expect(composeAddress({ line: "Caferağa Mah., Moda Caddesi No: 12, ", site: "Moda Konakları B Blok", floor: "3", flat: "7" })).toBe("Caferağa Mah., Moda Caddesi No: 12, Moda Konakları B Blok, Kat 3, Daire 7");
    expect(composeAddress({ line: "Moda Konakları, Moda Cd. 12", site: "moda konakları" })).toBe("Moda Konakları, Moda Cd. 12");
    expect(composeAddress({ line: "Caferağa Mah. Moda Cad. No 12 Daire 5" })).toBe("Caferağa Mah. Moda Cad. No 12 Daire 5");
  });
});
