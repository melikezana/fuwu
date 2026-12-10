import { NextResponse } from "next/server";
import { cardCheckoutEnabled, directPurchaseEnabled } from "@/lib/prelaunch";
import { getPayAtDoorEnabled } from "@/services/legal/intermediary";

export const dynamic = "force-dynamic";

/**
 * Hangi ödeme yöntemleri açık? Web Fuwi kartı ve mobil ödeme ekranı yalnızca açık olanları gösterir.
 * Şirket kurulana kadar kapıda ödeme; kart açıldığında ikisi birlikte sunulur. Asıl kontrol sunucuda ve
 * veritabanındadır (kapalı yöntemle sipariş reddedilir); bu uç nokta yalnızca ekranı doğru çizmek içindir.
 */
export async function GET() {
  const open = directPurchaseEnabled();
  const payAtDoor = open ? await getPayAtDoorEnabled() : false;
  return NextResponse.json({ card: open && cardCheckoutEnabled(), payAtDoor }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
}
