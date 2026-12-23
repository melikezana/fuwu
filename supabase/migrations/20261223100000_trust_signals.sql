-- Güven katmanı (23 Aralık 2026): admin için risk sinyalleri — kural tabanlı, kişisel veri yok.
-- Airbnb Trust mühendisliğinin ilkesi: önce basit sezgisel kurallar ve anomali tespiti, veri birikince model.
-- Bu RPC yalnızca sayaçlar ve kimlikler döndürür; metin, telefon, adres hiçbir zaman çıkmaz. Puanlama TS tarafında
-- (src/lib/trust/risk-signals.ts) yapılır ki birim testle doğrulanabilsin.

create or replace function public.admin_trust_signals(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days,30),1),365));
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 return jsonb_build_object(
   -- Aynı telefonla birden fazla başvuru/usta kaydı (hesap çoğaltma)
   'duplicate_phone_applications', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select a.id as application_id, a.status,
             (select count(*) from public.provider_applications b where regexp_replace(b.phone, '\D', '', 'g') = regexp_replace(a.phone, '\D', '', 'g') and b.id <> a.id) as other_applications,
             (select count(*) from public.providers p where regexp_replace(p.phone, '\D', '', 'g') = regexp_replace(a.phone, '\D', '', 'g')) as existing_providers
      from public.provider_applications a where a.status = 'pending') r),
   -- Aynı kullanıcıdan birden fazla bekleyen başvuru
   'multi_pending_users', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select user_id, count(*) as pending from public.provider_applications where status = 'pending' and user_id is not null group by user_id having count(*) > 1) r),
   -- Bekleyen başvurularda profil fotoğrafı ve tanıtım eksikliği (sahte/boş başvuru sinyali)
   'thin_applications', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select id as application_id, (profile_image_path is null and profile_image_url is null) as no_photo,
             (coalesce(length(btrim(introduction)), 0) < 20) as no_intro, experience_years, created_at
      from public.provider_applications where status = 'pending') r),
   -- Son dönemde çok iptal eden müşteriler
   'cancel_heavy_customers', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select customer_id, count(*) filter (where status = 'CANCELLED' and cancelled_by = 'customer') as cancelled, count(*) as total
      from public.commerce_orders where created_at >= since group by customer_id
      having count(*) filter (where status = 'CANCELLED' and cancelled_by = 'customer') >= 2) r),
   -- Çok iptal eden ustalar
   'cancel_heavy_providers', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select provider_id, count(*) filter (where status = 'CANCELLED' and cancelled_by = 'provider') as cancelled, count(*) as total
      from public.commerce_orders where created_at >= since group by provider_id
      having count(*) filter (where status = 'CANCELLED' and cancelled_by = 'provider') >= 2) r),
   -- Aynı adres metnini kullanan farklı müşteri sayısı (hesap çoğaltma / sahte sipariş)
   'shared_addresses', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select md5(lower(regexp_replace(address, '\s+', ' ', 'g'))) as address_key, count(distinct customer_id) as customers, count(*) as orders
      from public.commerce_orders where created_at >= since group by 1 having count(distinct customer_id) >= 3) r),
   -- Varıştan 10 dakikadan kısa sürede "iş bitti" (sahte tamamlama)
   'instant_completions', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select id as order_id, provider_id, extract(epoch from (service_completed_at - arrival_verified_at))::integer as seconds
      from public.commerce_orders where created_at >= since and service_completed_at is not null and arrival_verified_at is not null
        and service_completed_at - arrival_verified_at < interval '10 minutes') r),
   -- Ek iş toplamı sipariş toplamını aşan siparişler (ek ücret şişirme)
   'extra_heavy_orders', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select o.id as order_id, o.provider_id, o.total_minor, coalesce(sum(c.extra_minor), 0) as extras_minor
      from public.commerce_orders o join public.order_scope_changes c on c.order_id = o.id and c.status = 'accepted'
      where o.created_at >= since group by o.id having coalesce(sum(c.extra_minor), 0) > o.total_minor) r),
   -- Hesap açılışından 1 saat içinde yazılan yorumlar (kendi kendine yorum)
   'fresh_account_reviews', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select r.id as review_id, r.provider_id, r.rating, extract(epoch from (r.created_at - p.created_at))::integer as account_age_seconds
      from public.reviews r join public.profiles p on p.id = r.user_id
      where r.created_at >= since and r.created_at - p.created_at < interval '1 hour') r),
   -- Siparişi olmadan yorum yazan kullanıcılar
   'reviews_without_order', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
      select r.id as review_id, r.provider_id, r.rating from public.reviews r
      where r.created_at >= since and not exists (select 1 from public.commerce_orders o where o.customer_id = r.user_id and o.provider_id = r.provider_id)) r)
 );
end $$;
revoke all on function public.admin_trust_signals(integer) from public, anon, authenticated;
grant execute on function public.admin_trust_signals(integer) to authenticated, service_role;
comment on function public.admin_trust_signals(integer) is 'Admin: kural tabanlı risk sinyalleri (sayaç + kimlik, metin yok). Puanlama src/lib/trust/risk-signals.ts.';

-- Yorum analizi için admin okuma: son yorumlar (metin dahil; yalnızca admin). reviews RLS zaten adminin okumasına izin
-- veriyorsa bu fonksiyon yalnızca sıralı/limitli erişim sağlar.
create or replace function public.admin_recent_reviews(p_limit integer default 100)
returns table (id uuid, provider_id uuid, rating smallint, comment text, created_at timestamptz, has_order boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.provider_id, r.rating, r.comment, r.created_at,
         exists (select 1 from public.commerce_orders o where o.customer_id = r.user_id and o.provider_id = r.provider_id) as has_order
  from public.reviews r
  where public.current_user_is_admin()
  order by r.created_at desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;
revoke all on function public.admin_recent_reviews(integer) from public, anon, authenticated;
grant execute on function public.admin_recent_reviews(integer) to authenticated, service_role;
comment on function public.admin_recent_reviews(integer) is 'Admin: yorum analizi için son yorumlar; WHERE current_user_is_admin().';
