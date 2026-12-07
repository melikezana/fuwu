import { supabase } from "./supabase";

// Usta profili: sitedeki /providers/[id] ile aynı kaynak. Yalnızca yayımlı (aktif ve onaylı) ustalar okunur;
// yorumlar yalnızca gerçek, tamamlanmış siparişlerden gelenlerdir (verified_live).

export type ProviderProfile = {
  id: string;
  name: string;
  description: string | null;
  experienceYears: number | null;
  rating: number | null;
  reviewCount: number;
  verified: boolean;
  identityVerified: boolean;
  phoneVerified: boolean;
  photo: string | null;
  category: string | null;
  district: string | null;
  responseMinutes: number | null;
};

export type ProviderReview = { id: string; rating: number; comment: string; createdAt: string };

type Row = {
  id: string; name: string; description: string | null; experience_years: number | null; rating: number | null; review_count: number | null;
  is_verified: boolean | null; identity_verified: boolean | null; phone_verified: boolean | null; profile_image_url: string | null; response_time_minutes: number | null;
  category: { name: string } | { name: string }[] | null; district: { name: string } | { name: string }[] | null;
};

const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? value[0] ?? null : value);

export async function fetchProviderProfile(id: string): Promise<{ profile: ProviderProfile | null; reviews: ProviderReview[] }> {
  if (!supabase) return { profile: null, reviews: [] };
  const [provider, reviews] = await Promise.all([
    supabase
      .from("providers")
      .select("id,name,description,experience_years,rating,review_count,is_verified,identity_verified,phone_verified,profile_image_url,response_time_minutes,category:service_categories(name),district:districts(name)")
      .eq("id", id)
      .eq("is_active", true)
      .eq("is_approved", true)
      .maybeSingle(),
    supabase.rpc("public_provider_reviews", { p_provider_id: id }),
  ]);
  const row = provider.error ? null : (provider.data as Row | null);
  const profile: ProviderProfile | null = row
    ? {
        id: row.id,
        name: row.name,
        description: row.description?.trim() || null,
        experienceYears: row.experience_years,
        rating: (row.review_count ?? 0) > 0 ? row.rating : null,
        reviewCount: row.review_count ?? 0,
        verified: Boolean(row.is_verified),
        identityVerified: Boolean(row.identity_verified),
        phoneVerified: Boolean(row.phone_verified),
        photo: row.profile_image_url,
        category: one(row.category)?.name ?? null,
        district: one(row.district)?.name ?? null,
        responseMinutes: row.response_time_minutes,
      }
    : null;
  const list = reviews.error ? [] : ((reviews.data ?? []) as { id: string; rating: number; comment: string | null; created_at: string; verified_live?: boolean }[]);
  return {
    profile,
    reviews: list
      .filter((r) => r.verified_live === true)
      .slice(0, 5)
      .map((r) => ({ id: r.id, rating: Math.max(1, Math.min(5, Math.round(r.rating))), comment: (r.comment ?? "").trim(), createdAt: r.created_at })),
  };
}

/** Demo modu için açıkça örnek olan profil: doğrulama rozetleri ve tanıtım; puan ve yorum gösterilmez. */
export function demoProfile(id: string, name: string): ProviderProfile {
  return {
    id, name, description: "Örnek usta profili. Gerçek ustalarda burada ustanın kendi tanıtımı, deneyimi ve FUWU'da tamamladığı işlerden gelen yorumlar görünür.",
    experienceYears: 8, rating: null, reviewCount: 0, verified: true, identityVerified: true, phoneVerified: true,
    photo: null, category: "Tesisat", district: "İstanbul", responseMinutes: 15,
  };
}
