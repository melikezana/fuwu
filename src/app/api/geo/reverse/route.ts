import { NextRequest, NextResponse } from "next/server";
import { districtFromNames, inIstanbul, isValidPoint, nearestDistrictSlug } from "@/lib/geo/istanbul";
import { checkApiRateLimit, getApiRateLimitHeaders } from "@/lib/security/apiRateLimit";

/**
 * Konumdan adres (web). Tarayıcının adres çözümleyicisi olmadığı için OpenStreetMap Nominatim kullanılır.
 * - Varsayılan (Fuwi'de ilçe bulma): nokta ~110 m'ye (3 basamak) yuvarlanır; sonuç mahalle ve cadde düzeyidir.
 * - precise=1 (sipariş adresinde kullanıcı "Konumumu kullan"a bastığında, Getir / Trendyol Go gibi): nokta ~1 m
 *   (5 basamak) gönderilir; cadde/sokak, bina numarası ve biliniyorsa site / apartman adı döner.
 * Gizlilik: nokta kaydedilmez ve günlüğe yazılmaz. Nominatim yanıt vermezse en yakın ilçe merkezi döner.
 * Telefon uygulaması bu adresi kullanmaz; cihazın kendi adres çözümleyicisini kullanır.
 */

const reverseRateLimitConfig = { action: "api.geo.reverse", limit: 30, windowMs: 10 * 60 * 1000 } as const;
const USER_AGENT = "FUWU/1.0 (+https://www.fuwu.com.tr; fuwuhizmet@gmail.com)";

type NominatimAddress = Partial<Record<"road" | "house_number" | "building" | "residential" | "neighbourhood" | "quarter" | "suburb" | "town" | "county" | "city_district" | "district" | "municipality" | "city" | "village", string>>;
type NominatimBody = { address?: NominatimAddress; name?: string; addresstype?: string; type?: string };

function json(body: Record<string, unknown>, init?: ResponseInit) {
  return NextResponse.json(body, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } });
}

/** "Caferağa Mahallesi" → "Caferağa Mah."; varsayılanda mahalle/semt ve cadde (kapı numarası yok). */
function areaLine(address: NominatimAddress) {
  const area = address.neighbourhood ?? address.quarter ?? address.suburb ?? address.village ?? null;
  const short = area?.replace(/\s+Mahallesi$/i, " Mah.") ?? null;
  return { area: short, line: [short, address.road].filter(Boolean).join(", ") || null };
}

/** Kesin adres: "Caferağa Mah., Moda Cd. No: 12" ve ayrı alan olarak site / apartman adı. */
function preciseLine(body: NominatimBody) {
  const address = body.address ?? {};
  const { area } = areaLine(address);
  const number = address.house_number?.trim().slice(0, 12) || null;
  const street = address.road ? `${address.road}${number ? ` No: ${number}` : ""}` : null;
  const named = body.name?.trim() && ["building", "residential", "apartments", "house"].includes(body.addresstype ?? body.type ?? "") ? body.name.trim() : null;
  const building = (address.building ?? address.residential ?? named)?.trim().slice(0, 80) || null;
  return { area, street, number, building, line: [area, street].filter(Boolean).join(", ") || null };
}

export async function GET(request: NextRequest) {
  const rateLimit = await checkApiRateLimit(request, reverseRateLimitConfig);
  if (!rateLimit.allowed) return json({ error: "rate_limit" }, { status: 429, headers: getApiRateLimitHeaders(rateLimit) });

  const params = request.nextUrl.searchParams;
  const rawLat = params.get("lat")?.trim(), rawLng = params.get("lng")?.trim();
  const point = { lat: rawLat ? Number(rawLat) : Number.NaN, lng: rawLng ? Number(rawLng) : Number.NaN };
  if (!isValidPoint(point)) return json({ error: "invalid_point" }, { status: 400 });
  if (!inIstanbul(point)) return json({ district: null, area: null, line: null, outside: true, source: "none" });

  const fallback = nearestDistrictSlug(point);
  const precise = params.get("precise") === "1";
  const digits = precise ? 5 : 3;
  const lat = point.lat.toFixed(digits), lng = point.lng.toFixed(digits);
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=${precise ? 18 : 17}&accept-language=tr&lat=${lat}&lon=${lng}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(3500),
      next: { revalidate: 60 * 60 * 24 * 7 },
    });
    if (!response.ok) throw new Error(`nominatim ${response.status}`);
    const body = (await response.json()) as NominatimBody;
    const address = body.address ?? {};
    const district = districtFromNames([address.town, address.county, address.city_district, address.district, address.municipality, address.suburb]) ?? fallback;
    return json({ district, ...(precise ? preciseLine(body) : areaLine(address)), precise, outside: false, source: "osm", attribution: "© OpenStreetMap katkıcıları" });
  } catch {
    return json({ district: fallback, area: null, line: null, outside: false, source: "center" });
  }
}
