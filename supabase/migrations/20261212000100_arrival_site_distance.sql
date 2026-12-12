-- Varış bildirimi için ustanın sipariş adresine uzaklığı. Önceden yalnızca "adreste mi" (≤200 m) dönüyordu;
-- müşteri uygulamayı kapatmış olsa da "Ustan yaklaştı, ~X dk" bildirimi bu mesafeyle gönderilir.
-- Aynı imza ve dönüş türü: yetkiler korunur, eski alanlar aynen kalır (yalnızca site_distance_m eklenir).
create or replace function fuwu_private.presence_state(p_order_id uuid) returns jsonb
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
  'site_distance_m',case when sd is null then null else round(sd)::int end,
  'provider_at_site',coalesce(sd<=200,false),
  'customer_at_site',coalesce(cd<=200,false),
  'radius_m',200);
end $$;
revoke all on function fuwu_private.presence_state(uuid) from public,anon,authenticated;
