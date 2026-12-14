-- FUWU: ürün analitiği (birinci taraf, gizliliğe duyarlı) ve kurucu paneli metrikleri.
-- Olay adları standarttır; doğrudan tanımlayıcı (ad, e-posta, telefon, adres) yoktur. user_id sözde-anonim kimliktir ve
-- 90 gün sonra silinir (aşağıdaki cron); istemciden gelen huni olaylarında user_id hiç yazılmaz.
-- Adres, kimlik belgesi, mesaj, parola ya da ödeme bilgisi bu tabloya hiçbir zaman yazılmaz (sunucu allowlist uygular).

create table if not exists public.product_events (
 id bigint generated always as identity primary key,
 event text not null check (event in (
  'signup_started','signup_completed','category_viewed','ai_diagnosis_started','ai_diagnosis_completed','provider_viewed',
  'booking_started','booking_confirmed','booking_cancelled','service_completed','price_change_requested','price_change_approved',
  'support_requested','provider_onboarding_completed')),
 actor_role text not null default 'anonymous' check (actor_role in ('anonymous','customer','provider','admin')),
 user_id uuid references auth.users(id) on delete set null,
 order_id uuid references public.commerce_orders(id) on delete set null,
 category text check (category is null or char_length(category) <= 80),
 district text check (district is null or char_length(district) <= 80),
 source text check (source is null or char_length(source) <= 40),
 created_at timestamptz not null default now()
);
create index if not exists product_events_event_created_idx on public.product_events(event, created_at desc);
create index if not exists product_events_user_idx on public.product_events(user_id);
create index if not exists product_events_order_idx on public.product_events(order_id);
alter table public.product_events enable row level security;
revoke all on public.product_events from anon, authenticated;
create policy product_events_server_only on public.product_events as restrictive for all to anon,authenticated using (false) with check (false);
comment on table public.product_events is 'Ürün analitiği: standart olay adları, kişisel veri yok; yalnızca sunucu yazar, yalnızca admin RPC okur.';

-- Kurucu paneli: gerçek tablolardan hesaplanan metrikler. Veri yoksa 0 döner; arayüz "henüz veri yok" yazar.
-- Ölçülmeyen kalemler (reklam harcaması, yapay zekâ maliyeti) null döner; asla tahmin edilmez.
create or replace function public.admin_founder_metrics(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare days integer := least(greatest(coalesce(p_days, 30), 1), 365);
        since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 return jsonb_build_object(
  'version', 1,
  'days', days,
  'users', jsonb_build_object(
   'customers_registered', (select count(*) from public.profiles where role = 'customer'),
   'providers_registered', (select count(*) from public.profiles where role = 'provider'),
   'providers_verified', (select count(*) from public.providers p where public.provider_is_published(p.id)),
   'customers_active', (select count(distinct o.customer_id) from public.commerce_orders o where o.created_at >= since),
   'providers_active', (select count(distinct o.provider_id) from public.commerce_orders o where o.created_at >= since and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED'))),
  'funnel', jsonb_build_object(
   'events_daily', (select coalesce(jsonb_agg(to_jsonb(r) order by r.day), '[]'::jsonb) from (
     select to_char(e.created_at at time zone 'Europe/Istanbul','YYYY-MM-DD') as day, count(*) as events
     from public.product_events e where e.created_at >= now() - interval '14 days' and e.event in ('category_viewed','ai_diagnosis_started','provider_viewed','booking_started') group by 1) r),
   'events', (select coalesce(jsonb_object_agg(event, total), '{}'::jsonb) from (select event, count(*) as total from public.product_events where created_at >= since group by event) s),
   'bookings_started', (select count(*) from public.product_events where event = 'booking_started' and created_at >= since),
   'bookings_confirmed', (select count(*) from public.commerce_orders o where o.created_at >= since and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED','DISPUTED')),
   'services_completed', (select count(*) from public.commerce_orders o where o.status = 'COMPLETED' and o.service_completed_at >= since),
   'cancelled', (select count(*) from public.commerce_orders o where o.status in ('CANCELLED','REFUND_PENDING','REFUNDED') and o.updated_at >= since),
   'disputed', (select count(*) from public.commerce_orders o where o.status = 'DISPUTED' and o.updated_at >= since),
   'repeat_customers', (select count(*) from (select customer_id from public.commerce_orders where status = 'COMPLETED' group by customer_id having count(*) >= 2) r),
   'completed_customers', (select count(distinct customer_id) from public.commerce_orders where status = 'COMPLETED')),
  'demand', jsonb_build_object(
   'by_district', (select coalesce(jsonb_agg(to_jsonb(r) order by r.total desc), '[]'::jsonb) from (select district_name as district, count(*) as total from public.commerce_orders where created_at >= since group by 1 order by 2 desc limit 12) r),
   'by_service', (select coalesce(jsonb_agg(to_jsonb(r) order by r.total desc), '[]'::jsonb) from (select service_name as service, count(*) as total from public.commerce_orders where created_at >= since group by 1 order by 2 desc limit 12) r),
   'ai_demand', (select coalesce(jsonb_agg(to_jsonb(r) order by r.total desc), '[]'::jsonb) from (select coalesce(category,'(bilinmiyor)') as category, count(*) as total from public.product_events where event = 'ai_diagnosis_completed' and created_at >= since group by 1 order by 2 desc limit 12) r)),
  'money', jsonb_build_object(
   'gmv_minor', (select coalesce(sum(total_minor),0) from public.commerce_orders where status = 'COMPLETED' and service_completed_at >= since),
   'commission_minor', (select coalesce(sum(commission_minor),0) from public.commerce_orders where status = 'COMPLETED' and service_completed_at >= since),
   'processor_fee_minor', (select coalesce(sum(coalesce(processor_fee_minor,0)),0) from public.commerce_orders where status = 'COMPLETED' and service_completed_at >= since and payment_method <> 'PAY_AT_DOOR'),
   'pay_at_door_share', (select coalesce(count(*) filter (where payment_method = 'PAY_AT_DOOR'),0) from public.commerce_orders where status = 'COMPLETED' and service_completed_at >= since),
   'contribution_per_order_minor', (select case when count(*) = 0 then null else (coalesce(sum(commission_minor),0) - coalesce(sum(coalesce(processor_fee_minor,0)),0)) / count(*) end from public.commerce_orders where status = 'COMPLETED' and service_completed_at >= since),
   'ai_cost_minor', null,
   'ad_spend_minor', null,
   'cac_minor', null),
  'timing', jsonb_build_object(
   'avg_minutes_to_confirm', (select round(avg(extract(epoch from (c.confirmed_at - o.created_at)) / 60)::numeric, 1)
     from public.commerce_orders o join lateral (select min(created_at) confirmed_at from public.order_status_events s where s.order_id = o.id and s.status = 'CONFIRMED') c on c.confirmed_at is not null
     where o.created_at >= since and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED')),
   'avg_minutes_departure_to_start', (select round(avg(extract(epoch from (o.arrival_verified_at - d.created_at)) / 60)::numeric, 1)
     from public.commerce_orders o join public.order_status_events d on d.order_id = o.id and d.status = 'PROVIDER_ON_THE_WAY'
     where o.arrival_verified_at is not null and o.created_at >= since))
 );
end $$;
revoke all on function public.admin_founder_metrics(integer) from public, anon, authenticated;
grant execute on function public.admin_founder_metrics(integer) to authenticated, service_role;
comment on function public.admin_founder_metrics(integer) is 'Yalnızca admin. Kurucu paneli metrikleri; kişisel veri döndürmez; ölçülmeyen kalemler null döner.';

-- Saklama: 90 günden eski olaylarda sözde-anonim kimlik silinir (olay sayımı kalır). pg_cron yoksa (yerel test) atlanır.
do $do$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.unschedule(jobid) from cron.job where jobname='fuwu-product-events-retention';
  perform cron.schedule('fuwu-product-events-retention', '17 3 * * *', $job$update public.product_events set user_id=null where user_id is not null and created_at < now() - interval '90 days'$job$);
 end if;
end $do$;
