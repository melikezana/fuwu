-- Konum: (1) ustanın çalışma noktası, müşteriye yalnızca yaklaşık uzaklık olarak yansır;
-- (2) siparişin varış noktası (müşterinin konumdan seçtiği adres), canlı takip haritası ve ustanın yol tarifi için.
-- KVKK: ustanın koordinatı hiçbir istemciye dönmez (yalnızca kendisine); uzaklık 100 m'ye yuvarlanır.
-- Varış noktası yalnızca siparişin müşterisine ve aktif siparişte ustasına görünür; sipariş bitince silinir.
begin;

create table fuwu_private.provider_base_location (
 provider_id uuid primary key references public.providers(id) on delete cascade,
 lat double precision not null check(lat between 35.5 and 42.5),
 lng double precision not null check(lng between 25.5 and 45.0),
 updated_at timestamptz not null default now()
);
revoke all on fuwu_private.provider_base_location from public,anon,authenticated;

-- Usta kendi çalışma noktasını kaydeder (null ile siler). Türkiye dışı nokta kabul edilmez.
create function public.provider_set_base_location(p_lat double precision,p_lng double precision)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_provider uuid;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select id into v_provider from public.providers where user_id=auth.uid() order by created_at limit 1;
 if v_provider is null then raise exception 'provider_required' using errcode='42501'; end if;
 if p_lat is null or p_lng is null then
  delete from fuwu_private.provider_base_location where provider_id=v_provider;
  return jsonb_build_object('saved',false);
 end if;
 if p_lat not between 35.5 and 42.5 or p_lng not between 25.5 and 45.0 then return jsonb_build_object('error','outside_service_area'); end if;
 insert into fuwu_private.provider_base_location(provider_id,lat,lng)
 values(v_provider,round(p_lat::numeric,4)::double precision,round(p_lng::numeric,4)::double precision)
 on conflict(provider_id) do update set lat=excluded.lat,lng=excluded.lng,updated_at=now();
 return jsonb_build_object('saved',true);
end $$;

-- Ustanın kendi kayıtlı noktası (yalnızca kendisine); kayıt yoksa boş.
create function public.provider_base_location() returns jsonb
language sql stable security definer set search_path='' as $$
 select (select jsonb_build_object('lat',b.lat,'lng',b.lng,'updated_at',b.updated_at)
  from fuwu_private.provider_base_location b join public.providers p on p.id=b.provider_id
  where p.user_id=auth.uid() order by p.created_at limit 1)
$$;

-- Müşterinin noktasından onaylı ustalara yaklaşık uzaklık (100 m'ye yuvarlı, en az 100 m) ve ustanın ana ilçesi.
-- Çalışma noktası olmayan ustada distance_m boş döner; istemci ilçe merkezinden yaklaşık değer kullanabilir.
create function public.commerce_provider_distances(p_lat double precision,p_lng double precision,p_provider_ids uuid[])
returns table(provider_id uuid,distance_m integer,district_id uuid)
language sql stable security definer set search_path='' as $$
 select p.id,
  case when b.provider_id is null then null
   else greatest(100,(round(fuwu_private.distance_m(p_lat,p_lng,b.lat,b.lng)/100)*100))::integer end,
  p.district_id
 from public.providers p
 left join fuwu_private.provider_base_location b on b.provider_id=p.id
 where p_lat between 35.5 and 42.5 and p_lng between 25.5 and 45.0
  and p.id=any(p_provider_ids[1:20]) and p.is_active and p.is_approved
$$;

create table fuwu_private.order_destination (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 lat double precision not null check(lat between 35.5 and 42.5),
 lng double precision not null check(lng between 25.5 and 45.0),
 set_at timestamptz not null default now()
);
revoke all on fuwu_private.order_destination from public,anon,authenticated;

-- Müşteri, siparişinin adresini konumdan seçtiyse varış noktasını kaydeder (iş başlamadan önce değiştirebilir).
create function public.commerce_set_order_destination(p_order_id uuid,p_lat double precision,p_lng double precision)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 if o.id is null or o.customer_id is distinct from auth.uid() then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if o.status not in ('PENDING_PAYMENT','CONFIRMED','PROVIDER_ON_THE_WAY') then return jsonb_build_object('error','order_not_active'); end if;
 if p_lat is null or p_lng is null or p_lat not between 35.5 and 42.5 or p_lng not between 25.5 and 45.0 then
  return jsonb_build_object('error','outside_service_area');
 end if;
 insert into fuwu_private.order_destination(order_id,lat,lng)
 values(o.id,round(p_lat::numeric,5)::double precision,round(p_lng::numeric,5)::double precision)
 on conflict(order_id) do update set lat=excluded.lat,lng=excluded.lng,set_at=now();
 return jsonb_build_object('saved',true);
end $$;

-- Varış noktası: siparişin müşterisine (aktifken) ve ustasına (onaylandıktan iş bitene kadar).
create function public.commerce_order_destination(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.commerce_orders; d fuwu_private.order_destination; v_side text;
begin
 if auth.uid() is null then return null; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 if o.id is null then return null; end if;
 v_side:=fuwu_private.presence_side(o);
 if v_side is null then return null; end if;
 if v_side='provider' and o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS') then return null; end if;
 select * into d from fuwu_private.order_destination where order_id=o.id;
 if d.order_id is null then return null; end if;
 return jsonb_build_object('lat',d.lat,'lng',d.lng);
end $$;

-- Sipariş aktif durumdan çıkınca varış noktası silinir.
create function fuwu_private.purge_order_destination() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status not in ('PENDING_PAYMENT','CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS') then
  delete from fuwu_private.order_destination where order_id=new.id;
 end if;
 return new;
end $$;
create trigger commerce_order_destination_purge after update of status on public.commerce_orders
 for each row when (old.status is distinct from new.status) execute function fuwu_private.purge_order_destination();

revoke all on function fuwu_private.purge_order_destination() from public,anon,authenticated;
revoke all on function public.provider_set_base_location(double precision,double precision),public.provider_base_location(),
 public.commerce_set_order_destination(uuid,double precision,double precision),public.commerce_order_destination(uuid),
 public.commerce_provider_distances(double precision,double precision,uuid[]) from public,anon;
grant execute on function public.provider_set_base_location(double precision,double precision),public.provider_base_location(),
 public.commerce_set_order_destination(uuid,double precision,double precision),public.commerce_order_destination(uuid) to authenticated;
grant execute on function public.commerce_provider_distances(double precision,double precision,uuid[]) to anon,authenticated;

commit;
