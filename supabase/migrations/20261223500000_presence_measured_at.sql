-- Güven denetimi (23 Aralık 2026) L-01/L-02/L-03: konum ölçüm zamanı sunucu kayıt zamanından ayrılır; eski ölçüm
-- "güncel" diye yazılamaz; şüpheli sıçrama (hız) işaretlenir. Mevcut çağrılar (4 parametre) çalışmaya devam eder.
alter table public.order_presence add column if not exists measured_at timestamptz;
alter table public.order_presence add column if not exists speed_m_s double precision check (speed_m_s is null or speed_m_s between 0 and 1000);
alter table public.order_presence add column if not exists suspicious boolean not null default false;
comment on column public.order_presence.measured_at is 'Cihazın GPS ölçüm zamanı (istemci bildirir, sunucu 90 sn sınırıyla doğrular); recorded_at sunucu zamanıdır.';
comment on column public.order_presence.suspicious is 'Önceki ölçüme göre 50 m/sn üstü hız: sahte/taklit konum sinyali; akışı durdurmaz, admin risk sinyali.';

drop function if exists public.trust_share_location(uuid,double precision,double precision,double precision);
create function public.trust_share_location(p_order_id uuid,p_lat double precision,p_lng double precision,p_accuracy double precision,p_measured_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; v_side text; prev public.order_presence; v_measured timestamptz; v_speed double precision; v_dist double precision; v_dt double precision;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 v_side:=fuwu_private.presence_side(o);
 if o.id is null or v_side is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS')
  or (o.status<>'IN_PROGRESS' and (now()<o.starts_at-interval '3 hours' or now()>o.ends_at+interval '24 hours')) then
  return jsonb_build_object('error','presence_closed');
 end if;
 if p_lat is null or p_lng is null or p_accuracy is null or 'NaN'::double precision in (p_lat,p_lng,p_accuracy)
  or p_lat not between -90 and 90 or p_lng not between -180 and 180 or p_accuracy not between 0 and 5000 then
  raise exception 'invalid_selection' using errcode='22023';
 end if;
 -- Ölçüm zamanı: verilmediyse sunucu zamanı; 90 sn'den eski ölçüm "güncel" diye kaydedilmez; gelecek zaman reddedilir.
 v_measured:=coalesce(p_measured_at, now());
 if v_measured < now()-interval '90 seconds' then return jsonb_build_object('error','stale_location'); end if;
 if v_measured > now()+interval '60 seconds' then raise exception 'invalid_selection' using errcode='22023'; end if;
 select * into prev from public.order_presence where order_id=o.id and side=v_side;
 -- Saniyede birden sık yazım yapılmaz; son durum döner.
 if prev.order_id is null or prev.recorded_at<=now()-interval '3 seconds' then
  if prev.order_id is not null then
   v_dist:=fuwu_private.distance_m(prev.lat,prev.lng,p_lat,p_lng);
   v_dt:=greatest(1, extract(epoch from (v_measured - coalesce(prev.measured_at, prev.recorded_at))));
   v_speed:=least(1000, v_dist / v_dt);
  end if;
  insert into public.order_presence(order_id,side,lat,lng,accuracy_m,recorded_at,measured_at,speed_m_s,suspicious)
   values(o.id,v_side,p_lat,p_lng,p_accuracy,now(),v_measured,v_speed,coalesce(v_speed>50 and v_dist>300,false))
  on conflict(order_id,side) do update set lat=excluded.lat,lng=excluded.lng,accuracy_m=excluded.accuracy_m,recorded_at=excluded.recorded_at,
   measured_at=excluded.measured_at,speed_m_s=excluded.speed_m_s,suspicious=excluded.suspicious;
 end if;
 return fuwu_private.presence_state(o.id)||jsonb_build_object('side',v_side);
end $$;
revoke all on function public.trust_share_location(uuid,double precision,double precision,double precision,timestamptz) from public,anon;
grant execute on function public.trust_share_location(uuid,double precision,double precision,double precision,timestamptz) to authenticated,service_role;

-- Tazelik: ölçüm zamanı varsa o kullanılır (sunucu zamanı değil); şüpheli sıçrama durum nesnesine eklenir (koordinat yok).
create or replace function fuwu_private.presence_state(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.order_presence; v public.order_presence; s fuwu_private.order_site; d double precision; sd double precision; cd double precision;
begin
 select * into c from public.order_presence where order_id=p_order_id and side='customer' and coalesce(measured_at,recorded_at)>now()-interval '2 minutes' and accuracy_m<=150;
 select * into v from public.order_presence where order_id=p_order_id and side='provider' and coalesce(measured_at,recorded_at)>now()-interval '2 minutes' and accuracy_m<=150;
 select * into s from fuwu_private.order_site where order_id=p_order_id;
 if c.order_id is not null and v.order_id is not null then d:=fuwu_private.distance_m(c.lat,c.lng,v.lat,v.lng); end if;
 if s.order_id is not null and v.order_id is not null then sd:=fuwu_private.distance_m(s.lat,s.lng,v.lat,v.lng); end if;
 if s.order_id is not null and c.order_id is not null then cd:=fuwu_private.distance_m(s.lat,s.lng,c.lat,c.lng); end if;
 return jsonb_build_object(
  'customer_shared',c.order_id is not null,
  'provider_shared',v.order_id is not null,
  'distance_m',case when d is null then null else round(d)::int end,
  'near',coalesce(d<=200,false),
  'site_set',s.order_id is not null,
  'site_distance_m',case when sd is null then null else round(sd)::int end,
  'provider_at_site',coalesce(sd<=200,false),
  'customer_at_site',coalesce(cd<=200,false),
  'provider_suspicious',coalesce(v.suspicious,false),
  'radius_m',200);
end $$;
revoke all on function fuwu_private.presence_state(uuid) from public,anon,authenticated;
