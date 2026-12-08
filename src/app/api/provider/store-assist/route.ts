import { NextRequest, NextResponse } from "next/server";
import { withCommerceApi } from "@/lib/commerce/api";
import { commerceRateLimit } from "@/lib/commerce/rate";
import { getCommerceCatalog } from "@/services/commerce";
import { getServerAuthContext } from "@/services/auth/server";
import { STORE_ASSIST_MAX_CHARS, buildStoreOptions, draftStoreSetup } from "@/services/ai/store-assist";

export const dynamic = "force-dynamic";

/**
 * "Fuwi ile mağazanı kur": ustanın serbest metninden mağaza taslağı çıkarır. Hiçbir şey kaydetmez.
 * Usta kimliği istemciden alınmaz; oturumdaki kullanıcının kendi usta profili kullanılır.
 * Metin saklanmaz ve günlüklere yazılmaz.
 */
async function handlePOST(request: NextRequest) {
  const { user, supabase } = await getServerAuthContext();
  if (!user || !supabase) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limited = await commerceRateLimit(request, "provider.store-assist", 12, 10 * 60_000, user.id);
  if (limited) return limited;
  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (text.length < 4 || text.length > STORE_ASSIST_MAX_CHARS) return NextResponse.json({ error: "store_text_invalid" }, { status: 400 });
  const { data: provider } = await supabase.from("providers").select("id,category_id").eq("user_id", user.id).maybeSingle();
  if (!provider) return NextResponse.json({ error: "provider_not_found" }, { status: 404 });
  const catalog = await getCommerceCatalog();
  if (catalog.unavailable) return NextResponse.json({ error: "store_unavailable" }, { status: 503 });
  const options = buildStoreOptions(catalog.services.filter(service => service.category_id === provider.category_id), catalog.variants, provider.id);
  const draft = await draftStoreSetup(text, options, catalog.districts);
  return NextResponse.json({ draft }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withCommerceApi(handlePOST);
