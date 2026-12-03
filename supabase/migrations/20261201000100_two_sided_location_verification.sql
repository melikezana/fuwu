-- İki taraflı konum doğrulaması (Martı TAG kalıbı).
-- İşin başında: kapı kodu yalnızca müşteri ve usta birbirine yakınken (≤200 m) üretilir ve yalnızca yakınken kullanılır.
-- İşin sonunda çift doğrulama: usta "işi bitirdim"i iş yerinde bildirir, müşteri de iş yerinde onaylar.
-- KVKK: her tarafın yalnızca son konumu tutulur (rota/geçmiş yok); karşı tarafa koordinat değil yalnızca mesafe gösterilir;
-- sipariş aktif durumdan çıkınca konumlar silinir; denetim kaydına yalnızca adım ve mesafe yazılır.
begin;

create table public.order_presence (
 order_id uuid not null references public.commerce_orders(id) on delete cascade,
 side text not null check(side in ('customer','provider')),
 lat double precision not null check(lat between -90 and 90),
 lng double precision not null check(lng between -180 and 180),
 accuracy_m double precision not null check(accuracy_m between 0 and 5000),
 recorded_at timestamptz not null default now(),
 primary key(order_id,side)
);
alter table public.order_presence enable row level security;
-- Doğrudan okuma/yazma yok: yalnızca aşağıdaki fonksiyonlar, katılımcı kontrolüyle erişir.
revoke all on public.order_presence from public,anon,authenticated;
grant all on public.order_presence to service_role;
create policy order_presence_server_only on public.order_presence as restrictive for all to anon,authenticated using (false) with check (false);
comment on policy order_presence_server_only on public.order_presence is 'Konum yalnızca trust_share_location / trust_presence üzerinden; koordinat istemciye dönmez.';

-- İş yeri: kapı kodu doğrulandığı anda müşterinin konumu. İş bitişi bu noktaya göre doğrulanır.
create table fuwu_private.order_site (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 lat double precision not null,
 lng double precision not null,
 set_at timestamptz not null default now()
);
revoke all on fuwu_private.order_site from public,anon,authenticated;

create function fuwu_private.distance_m(a_lat double precision,a_lng double precision,b_lat double precision,b_lng double precision)
returns double precision language sql immutable set search_path='' as $$
 select 2*6371000*asin(least(1,sqrt(power(sin(radians(b_lat-a_lat)/2),2)+cos(radians(a_lat))*cos(radians(b_lat))*power(sin(radians(b_lng-a_lng)/2),2))))
$$;

-- Kurallar tek yerde: yakınlık yarıçapı 200 m, konum en fazla 2 dakikalık, doğruluk en fazla 150 m.
create function fuwu_private.presence_state(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c public.order_presence; v public.order_presence; s fuwu_private.order_site; d double precision; sd double precision; cd double precision;
begin
 select * into c from public.order_presence where order_id=p_order_id and side='customer' and recorded_at>now()-interval '2 minutes' and accuracy_m<=150;
 select * into v from public.order_presence where order_id=p_order_id and side='provider' and recorded_at>now()-interval '2 minutes' and accuracy_m<=150;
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
  'provider_at_site',coalesce(sd<=200,false),
  'customer_at_site',coalesce(cd<=200,false),
  'radius_m',200);
end $$;

create function fuwu_private.presence_side(o public.commerce_orders) returns text
language sql stable security definer set search_path='' as $$
 select case when o.customer_id=auth.uid() then 'customer'
  when exists(select 1 from public.providers p where p.id=o.provider_id and p.user_id=auth.uid()) then 'provider' end
$$;

-- Konum paylaşımı: yalnızca siparişin müşterisi ve ustası, yalnızca aktif siparişte ve randevu penceresinde.
create function public.trust_share_location(p_order_id uuid,p_lat double precision,p_lng double precision,p_accuracy double precision)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; v_side text; v_last timestamptz;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 v_side:=fuwu_private.presence_side(o);
 if o.id is null or v_side is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 -- Başlamamış işte paylaşım randevu penceresinde açıktır; başlamış işte (bitiş onayı için) sipariş aktif kaldıkça açık kalır,
 -- aksi halde uzun süren ya da geç onaylanan işte bitiş doğrulaması imkânsızlaşır.
 if o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS')
  or (o.status<>'IN_PROGRESS' and (now()<o.starts_at-interval '3 hours' or now()>o.ends_at+interval '24 hours')) then
  return jsonb_build_object('error','presence_closed');
 end if;
 if p_lat is null or p_lng is null or p_accuracy is null or 'NaN'::double precision in (p_lat,p_lng,p_accuracy)
  or p_lat not between -90 and 90 or p_lng not between -180 and 180 or p_accuracy not between 0 and 5000 then
  raise exception 'invalid_selection' using errcode='22023';
 end if;
 select recorded_at into v_last from public.order_presence where order_id=o.id and side=v_side;
 -- Saniyede birden sık yazım yapılmaz; son durum döner.
 if v_last is null or v_last<=now()-interval '3 seconds' then
  insert into public.order_presence(order_id,side,lat,lng,accuracy_m,recorded_at) values(o.id,v_side,p_lat,p_lng,p_accuracy,now())
  on conflict(order_id,side) do update set lat=excluded.lat,lng=excluded.lng,accuracy_m=excluded.accuracy_m,recorded_at=excluded.recorded_at;
 end if;
 return fuwu_private.presence_state(o.id)||jsonb_build_object('side',v_side);
end $$;

create function public.trust_presence(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.commerce_orders; v_side text;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 v_side:=fuwu_private.presence_side(o);
 if o.id is null or v_side is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 return fuwu_private.presence_state(o.id)||jsonb_build_object('side',v_side);
end $$;

-- Kapı kodu: önceki kurallar aynen, ek olarak iki taraf yakın olmalı.
create or replace function public.trust_issue_service_code(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; c public.order_completion_codes; secret text; bytes bytea; n integer;
begin
 if auth.uid() is null then raise exception 'forbidden' using errcode='42501'; end if;
 perform 1 from public.providers where id=(select provider_id from public.commerce_orders where id=p_order_id) for update;
 select * into o from public.commerce_orders where id=p_order_id for update;
 if o.id is null or o.customer_id<>auth.uid() or o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY') or o.arrival_verified_at is not null
 or now()<o.starts_at-interval '2 hours' or now()>o.ends_at+interval '2 hours' then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if not coalesce((fuwu_private.presence_state(o.id)->>'near')::boolean,false) then
  return jsonb_build_object('error','presence_required');
 end if;
 insert into public.order_completion_codes(order_id,code) values(o.id,null) on conflict do nothing;
 select * into c from public.order_completion_codes where order_id=o.id for update;
 if c.consumed_at is not null or (c.issued_at is not null and c.issued_at>now()-interval '15 minutes') then return jsonb_build_object('error','code_locked'); end if;
 -- Rejection sampling avoids modulo bias. gen_random_bytes is pgcrypto CSPRNG.
 loop
  bytes:=fuwu_private.random_bytes(); n:=get_byte(bytes,0)*65536+get_byte(bytes,1)*256+get_byte(bytes,2);
  exit when n<16200000;
 end loop;
 secret:=lpad(((n%900000)+100000)::text,6,'0');
 update public.order_completion_codes set code_hash=fuwu_private.hash_code(secret),issued_at=now(),expires_at=now()+interval '15 minutes',
 issued_provider_id=o.provider_id,failed_attempts=0,locked_until=null where order_id=o.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.code.issued',
  jsonb_build_object('distance_m',fuwu_private.presence_state(o.id)->'distance_m'));
 return jsonb_build_object('code',secret,'expires_at',now()+interval '15 minutes');
end $$;

-- Sipariş geçişleri: 20261124000200 sürümü aynen, başlangıç ve bitişe konum doğrulaması eklendi.
create or replace function public.commerce_transition_order(p_order_id uuid,p_status text,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; p public.providers; c public.order_completion_codes; next_status text; st jsonb;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into p from public.providers where id=(select provider_id from public.commerce_orders where id=p_order_id) for update;
 select * into o from public.commerce_orders where id=p_order_id for update;
 if o.id is null or (o.customer_id is distinct from auth.uid() and p.user_id is distinct from auth.uid()) then raise exception 'transition_forbidden' using errcode='42501'; end if;
 next_status:=p_status;
 -- Cayma hakkı (Yön. m.9, m.15/1-h): hizmetin ifasına başlanmadıkça müşteri ücretsiz vazgeçebilir; usta yolda olsa da.
 if p_status='CANCELLED' and o.customer_id=auth.uid() and (o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY') or (o.status='PENDING_PAYMENT' and o.starts_at>now())) then
  if o.payment_status='PAID' then next_status:='REFUND_PENDING'; end if;
 elsif p_status='DISPUTED' and o.customer_id=auth.uid() and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED') then null;
 elsif p.user_id=auth.uid() and o.customer_id<>auth.uid() and o.status='CONFIRMED' and p_status='PROVIDER_ON_THE_WAY' then null;
 elsif p.user_id=auth.uid() and o.customer_id<>auth.uid() and o.status='PROVIDER_ON_THE_WAY' and p_status='IN_PROGRESS' then
  -- Başlangıç doğrulaması: kod girilirken iki taraf yine yan yana olmalı. Bu kontrol kod denemesi sayılmaz.
  st:=fuwu_private.presence_state(o.id);
  if not coalesce((st->>'near')::boolean,false) then return jsonb_build_object('error','presence_required'); end if;
  select * into c from public.order_completion_codes where order_id=o.id for update;
  if c.order_id is null or c.code_hash is null or c.consumed_at is not null or c.expires_at<=now() or c.issued_provider_id is distinct from o.provider_id or c.failed_attempts>=5 or c.locked_until>now() then return jsonb_build_object('error','invalid_service_code'); end if;
  if p_code is null or p_code !~ '^[0-9]{6}$' or fuwu_private.hash_code(p_code,c.code_hash)<>c.code_hash then
   update public.order_completion_codes set failed_attempts=failed_attempts+1,locked_until=case when failed_attempts>=4 then expires_at else null end where order_id=o.id;
   insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.code.failed','{}');
   return jsonb_build_object('error','invalid_service_code');
  end if;
  update public.order_completion_codes set consumed_at=now(),code_hash=null where order_id=o.id;
  update public.commerce_orders set arrival_verified_at=now() where id=o.id;
  insert into fuwu_private.order_site(order_id,lat,lng) select order_id,lat,lng from public.order_presence where order_id=o.id and side='customer'
  on conflict(order_id) do update set lat=excluded.lat,lng=excluded.lng,set_at=now();
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.presence.verified',jsonb_build_object('step','arrival','distance_m',st->'distance_m'));
 elsif p_status='COMPLETED' and o.status='IN_PROGRESS' and o.customer_id=auth.uid() and o.service_completed_at is not null then
  -- Bitiş doğrulaması (müşteri): onay iş yerinde ve konum açıkken verilir. Konum kuralından önce başlamış işler etkilenmez.
  st:=fuwu_private.presence_state(o.id);
  if (st->>'site_set')::boolean and not (st->>'customer_at_site')::boolean then return jsonb_build_object('error','presence_required'); end if;
  update public.commerce_orders set customer_confirmed_at=now() where id=o.id;
  if (st->>'site_set')::boolean then
   insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.presence.verified',jsonb_build_object('step','customer_confirmation'));
  end if;
 elsif p_status='COMPLETED' and o.status='IN_PROGRESS' and p.user_id=auth.uid() and o.customer_id<>auth.uid() then
  if o.service_completed_at is null then
   -- Bitiş doğrulaması (usta): "işi bitirdim" iş yerinde ve konum açıkken bildirilir.
   st:=fuwu_private.presence_state(o.id);
   if (st->>'site_set')::boolean and not (st->>'provider_at_site')::boolean then return jsonb_build_object('error','presence_required'); end if;
   update public.commerce_orders set service_completed_at=now(),updated_at=now() where id=o.id;
   insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.completion.requested','{}');
  end if;
  return jsonb_build_object('status','IN_PROGRESS','awaiting_customer',true);
 else raise exception 'transition_forbidden' using errcode='42501'; end if;
 update public.commerce_orders set status=next_status,payment_status=case when next_status='REFUND_PENDING' then 'REFUND_PENDING' else payment_status end,updated_at=now() where id=o.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.order.transition',jsonb_build_object('from',o.status,'to',next_status));
 return jsonb_build_object('status',next_status);
end $$;

-- Sipariş aktif durumdan çıkınca (tamamlandı, iptal, itiraz, iade…) konumlar hemen silinir.
create function fuwu_private.purge_presence() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS') then
  delete from public.order_presence where order_id=new.id;
  delete from fuwu_private.order_site where order_id=new.id;
 end if;
 return new;
end $$;
create trigger trust_presence_purge after update of status on public.commerce_orders
 for each row when (old.status is distinct from new.status) execute function fuwu_private.purge_presence();

revoke all on function fuwu_private.distance_m(double precision,double precision,double precision,double precision),fuwu_private.presence_state(uuid),
 fuwu_private.presence_side(public.commerce_orders),fuwu_private.purge_presence() from public,anon,authenticated;
revoke all on function public.trust_share_location(uuid,double precision,double precision,double precision),public.trust_presence(uuid) from public,anon;
grant execute on function public.trust_share_location(uuid,double precision,double precision,double precision),public.trust_presence(uuid) to authenticated;

commit;
