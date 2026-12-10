-- Lansman dayanıklılığı (gerçek hayatta takılan anlar):
-- 1) Kapıda GPS yan yana göstermezse (bina içi sinyal, konum izni verilmemiş) müşteri "Usta yanımda" diyerek kapı
--    kodunu kendisi açabilir. Bu bir müşteri beyanıdır, denetim kaydına düşer; ustanın Face ID onayı ve kapı kodu yine zorunludur.
-- 2) Kod ekranı kaybolursa (sayfa yenilendi, başka cihaz) müşteri 2 dakika sonra yeni kod alabilir (eskisi geçersizleşir).
--    Sipariş başına en fazla 8 kod; kod denemesi sınırı (5) her kod için ayrıca geçerli.
-- 3) Usta "bitti" dediği, yalnızca müşteri onayı bekleyen iş açık sipariş sınırına (3) sayılmaz.
-- 4) Müşteri yakın tarihli randevuyu iptal edince ustaya bir kez SMS gider (yola çıkmasın).
begin;

alter table public.order_sms_dispatches drop constraint if exists order_sms_dispatches_event_check;
alter table public.order_sms_dispatches add constraint order_sms_dispatches_event_check check (event in ('provider_new_order','provider_cancelled'));

alter table public.order_completion_codes add column if not exists attested_at timestamptz;

create or replace function fuwu_private.issue_door_code(p_order_id uuid, p_attested boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; c public.order_completion_codes; secret text; bytes bytea; n integer; issued integer;
begin
 if auth.uid() is null then raise exception 'forbidden' using errcode='42501'; end if;
 perform 1 from public.providers where id=(select provider_id from public.commerce_orders where id=p_order_id) for update;
 select * into o from public.commerce_orders where id=p_order_id for update;
 if o.id is null or o.customer_id<>auth.uid() or o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY') or o.arrival_verified_at is not null
 or now()<o.starts_at-interval '2 hours' or now()>o.ends_at+interval '2 hours' then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if not p_attested and not coalesce((fuwu_private.presence_state(o.id)->>'near')::boolean,false) then
  return jsonb_build_object('error','presence_required');
 end if;
 insert into public.order_completion_codes(order_id,code) values(o.id,null) on conflict do nothing;
 select * into c from public.order_completion_codes where order_id=o.id for update;
 if c.consumed_at is not null or (c.issued_at is not null and c.issued_at>now()-interval '2 minutes') then return jsonb_build_object('error','code_locked'); end if;
 select count(*) into issued from public.audit_logs where entity_type='order' and entity_id=o.id and action='trust.code.issued';
 if issued>=8 then return jsonb_build_object('error','code_limit'); end if;
 -- Rejection sampling avoids modulo bias. gen_random_bytes is pgcrypto CSPRNG.
 loop
  bytes:=fuwu_private.random_bytes(); n:=get_byte(bytes,0)*65536+get_byte(bytes,1)*256+get_byte(bytes,2);
  exit when n<16200000;
 end loop;
 secret:=lpad(((n%900000)+100000)::text,6,'0');
 update public.order_completion_codes set code_hash=fuwu_private.hash_code(secret),issued_at=now(),expires_at=now()+interval '15 minutes',
 issued_provider_id=o.provider_id,failed_attempts=0,locked_until=null,attested_at=case when p_attested then now() end where order_id=o.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.code.issued',
  jsonb_build_object('distance_m',fuwu_private.presence_state(o.id)->'distance_m','customer_attested',p_attested));
 if p_attested then
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.presence.customer_attested',
   jsonb_build_object('presence',fuwu_private.presence_state(o.id)-'radius_m'));
 end if;
 return jsonb_build_object('code',secret,'expires_at',now()+interval '15 minutes','attested',p_attested);
end $$;
revoke all on function fuwu_private.issue_door_code(uuid,boolean) from public,anon,authenticated;

create or replace function public.trust_issue_service_code(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'forbidden' using errcode='42501'; end if;
 return fuwu_private.issue_door_code(p_order_id,false);
end $$;

-- Müşteri beyanı: "Usta yanımda". Konum yan yana göstermese de kapı kodu açılır.
create or replace function public.trust_attest_arrival(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'forbidden' using errcode='42501'; end if;
 return fuwu_private.issue_door_code(p_order_id,true);
end $$;
revoke all on function public.trust_attest_arrival(uuid) from public,anon;
grant execute on function public.trust_attest_arrival(uuid) to authenticated;

create or replace function public.commerce_transition_order(p_order_id uuid,p_status text,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; p public.providers; c public.order_completion_codes; next_status text; st jsonb; v_pro boolean;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into p from public.providers where id=(select provider_id from public.commerce_orders where id=p_order_id) for update;
 select * into o from public.commerce_orders where id=p_order_id for update;
 -- Usta tarafı: profil sahibi ya da bu siparişe atanmış etkin ekip üyesi.
 v_pro:=o.id is not null and o.customer_id is distinct from auth.uid() and (p.user_id=auth.uid() or fuwu_private.is_order_crew(o.id));
 if o.id is null or (o.customer_id is distinct from auth.uid() and not v_pro) then raise exception 'transition_forbidden' using errcode='42501'; end if;
 next_status:=p_status;
 -- Cayma hakkı (Yön. m.9, m.15/1-h): hizmetin ifasına başlanmadıkça müşteri ücretsiz vazgeçebilir; usta yolda olsa da.
 if p_status='CANCELLED' and o.customer_id=auth.uid() and (o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY') or (o.status='PENDING_PAYMENT' and o.starts_at>now())) then
  if o.payment_status='PAID' then next_status:='REFUND_PENDING'; end if;
 elsif p_status='DISPUTED' and o.customer_id=auth.uid() and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED') then null;
 elsif v_pro and o.status='CONFIRMED' and p_status='PROVIDER_ON_THE_WAY' then null;
 elsif v_pro and o.status='PROVIDER_ON_THE_WAY' and p_status='IN_PROGRESS' then
  -- Başlangıç doğrulaması: kod girilirken iki taraf yine yan yana olmalı. Bu kontrol kod denemesi sayılmaz.
  st:=fuwu_private.presence_state(o.id);
  select * into c from public.order_completion_codes where order_id=o.id for update;
  -- Konum yan yana göstermiyorsa (kapalı GPS, bina içi sinyal) müşteri "usta yanımda" diyerek kodu kendisi açmış olabilir.
  -- Bu yol yalnızca müşterinin açık beyanıyla çalışır; Face ID ve kapı kodu yine zorunludur.
  if not coalesce((st->>'near')::boolean,false) and not (c.order_id is not null and c.attested_at is not null and c.code_hash is not null and c.expires_at>now()) then
   return jsonb_build_object('error','presence_required');
  end if;
  -- Kimlik doğrulaması: son 10 dakikada kayıtlı bir cihazla Face ID / parmak izi onayı.
  -- İş bir ekip üyesine atanmışsa onay yalnızca o üyenin cihazından gelebilir. Bu kontrol kod denemesi sayılmaz.
  if not exists(select 1 from public.order_start_verifications v join public.provider_passkeys k on k.id=v.passkey_id
   left join public.order_crew_assignments a on a.order_id=o.id
   where v.order_id=o.id and v.consumed_at is null and v.verified_at>now()-interval '10 minutes'
   and k.provider_id=o.provider_id and k.revoked_at is null and (a.order_id is null or k.member_id=a.member_id)) then
   return jsonb_build_object('error','face_verification_required');
  end if;
  if c.order_id is null or c.code_hash is null or c.consumed_at is not null or c.expires_at<=now() or c.issued_provider_id is distinct from o.provider_id or c.failed_attempts>=5 or c.locked_until>now() then return jsonb_build_object('error','invalid_service_code'); end if;
  if p_code is null or p_code !~ '^[0-9]{6}$' or fuwu_private.hash_code(p_code,c.code_hash)<>c.code_hash then
   update public.order_completion_codes set failed_attempts=failed_attempts+1,locked_until=case when failed_attempts>=4 then expires_at else null end where order_id=o.id;
   insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.code.failed','{}');
   return jsonb_build_object('error','invalid_service_code');
  end if;
  update public.order_completion_codes set consumed_at=now(),code_hash=null where order_id=o.id;
  update public.order_start_verifications set consumed_at=now() where order_id=o.id;
  update public.commerce_orders set arrival_verified_at=now() where id=o.id;
  insert into fuwu_private.order_site(order_id,lat,lng) select order_id,lat,lng from public.order_presence where order_id=o.id and side='customer'
  on conflict(order_id) do update set lat=excluded.lat,lng=excluded.lng,set_at=now();
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.presence.verified',jsonb_build_object('step','arrival','distance_m',st->'distance_m','customer_attested',c.attested_at is not null));
 elsif p_status='COMPLETED' and o.status='IN_PROGRESS' and o.customer_id=auth.uid() and o.service_completed_at is not null then
  -- Bitiş doğrulaması (müşteri): onay iş yerinde ve konum açıkken verilir. Konum kuralından önce başlamış işler etkilenmez.
  st:=fuwu_private.presence_state(o.id);
  if (st->>'site_set')::boolean and not (st->>'customer_at_site')::boolean then return jsonb_build_object('error','presence_required'); end if;
  update public.commerce_orders set customer_confirmed_at=now() where id=o.id;
  if (st->>'site_set')::boolean then
   insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.presence.verified',jsonb_build_object('step','customer_confirmation'));
  end if;
 elsif p_status='COMPLETED' and o.status='IN_PROGRESS' and v_pro then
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

create or replace function public.commerce_place_order(p_offering_id uuid,p_starts_at timestamptz,p_district_id uuid,p_address text,p_idempotency_key uuid,
 p_expected_total_minor integer,p_addons jsonb,p_payment_method text,p_note text,p_fee_consent boolean,p_terms_version text,
 p_legal_version text,p_early_start_consent boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.provider_service_offerings; p public.providers; c public.service_catalog; o public.commerce_orders; slot_end timestamptz; q jsonb; note text;
 provider jsonb; intermediary jsonb; early boolean;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 if p_payment_method is null or p_payment_method not in ('CARD','PAY_AT_DOOR') then raise exception 'invalid_payment_method'; end if;
 if p_idempotency_key is null or p_address is null or length(btrim(p_address)) not between 10 and 1000 then raise exception 'invalid_address'; end if;
 note:=nullif(btrim(regexp_replace(coalesce(p_note,''),'[[:cntrl:]]',' ','g')),'');
 if note is not null and length(note)>500 then raise exception 'invalid_note'; end if;
 select * into f from public.provider_service_offerings where id=p_offering_id;
 if not found then raise exception 'offering_unavailable'; end if;
 -- Usta satırı kilitlenir: aynı saate iki sipariş aynı anda yazılamaz.
 select * into p from public.providers where id=f.provider_id for update;
 select * into o from public.commerce_orders where customer_id=auth.uid() and idempotency_key=p_idempotency_key;
 if found then
  if o.offering_id<>p_offering_id or o.starts_at<>p_starts_at or o.address<>btrim(p_address) or o.district_id<>p_district_id
   or o.total_minor is distinct from p_expected_total_minor or o.payment_method is distinct from p_payment_method then raise exception 'idempotency_conflict'; end if;
  return to_jsonb(o);
 end if;
 -- Ön bilgilendirme: sürüm güncel olmalı, taraf bilgileri eksiksiz olmalı (Yön. m.5, m.7).
 if p_legal_version is distinct from 'mesafeli-hizmet-2026-11-24' then raise exception 'legal_version_changed'; end if;
 provider:=fuwu_private.provider_legal_party(p.id);
 intermediary:=fuwu_private.intermediary_legal_party();
 if not coalesce((provider->>'ready')::boolean,false) or not coalesce((intermediary->>'ready')::boolean,false) then raise exception 'legal_identity_incomplete'; end if;
 -- Cayma süresi içinde başlayacak hizmet için açık onay (Yön. m.15/1-h).
 early:=p_starts_at < clock_timestamp()+interval '14 days';
 if early and p_early_start_consent is distinct from true then raise exception 'early_start_consent_required'; end if;
 if p_payment_method='PAY_AT_DOOR' then
  if coalesce((select value from public.app_settings where key='pay_at_door_enabled'),'true')<>'true' then raise exception 'pay_at_door_closed'; end if;
  -- Takvimi sahte siparişle kilitlemeyi önler: aynı anda en fazla 3 açık kapıda ödemeli sipariş.
  -- Usta "bitti" dediği ve yalnızca müşteri onayı bekleyen iş açık sayılmaz: onayı unutan müşteri yeni sipariş verebilsin.
  if (select count(*) from public.commerce_orders where customer_id=auth.uid() and payment_method='PAY_AT_DOOR' and status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS')
   and not (status='IN_PROGRESS' and service_completed_at is not null))>=3 then raise exception 'too_many_open_orders'; end if;
 end if;
 if (select count(*) from public.commerce_orders where customer_id=auth.uid() and status='PENDING_PAYMENT' and expires_at>clock_timestamp())>=3 then raise exception 'too_many_holds'; end if;
 if not (public.consume_user_rate_limit('commerce:place_order',10,3600000)->>'allowed')::boolean then raise exception 'rate_limit'; end if;
 select * into c from public.service_catalog where id=f.service_id;
 select s.ends_at into slot_end from public.commerce_slots(p_offering_id,(p_starts_at at time zone 'Europe/Istanbul')::date,p_district_id) s where s.starts_at=p_starts_at and s.starts_at>clock_timestamp()+interval '30 minutes';
 if slot_end is null then raise exception 'slot_unavailable'; end if;
 q:=public.commerce_quote_basket(p_offering_id,p_addons);
 if (q->>'total_minor')::integer is distinct from p_expected_total_minor then raise exception 'price_changed'; end if;
 if (q->>'customer_fee_minor')::integer>0 and (p_fee_consent is distinct from true or p_terms_version is distinct from 'fuwu-fees-v1') then raise exception 'fee_consent_required'; end if;
 insert into public.commerce_orders(customer_id,provider_id,offering_id,service_name,variant_name,scope,provider_name,district_id,district_name,address,starts_at,ends_at,
  total_minor,commission_minor,provider_gross_minor,expires_at,idempotency_key,service_price_minor,customer_fee_minor,provider_commission_bps,customer_fee_bps,fee_consent_at,fee_terms_version,
  payment_method,base_price_minor,addons,addons_minor,customer_note,legal_version,legal_accepted_at,early_start_consent_at,legal_parties)
 values(auth.uid(),p.id,f.id,c.name,(select name from public.service_variants where id=f.variant_id),c.scope,p.name,p_district_id,(select name from public.districts where id=p_district_id),btrim(p_address),p_starts_at,slot_end,
  (q->>'total_minor')::integer,(q->>'commission_minor')::integer,(q->>'provider_gross_minor')::integer,clock_timestamp()+interval '10 minutes',p_idempotency_key,
  (q->>'service_price_minor')::integer,(q->>'customer_fee_minor')::integer,(q->>'provider_commission_bps')::integer,(q->>'customer_fee_bps')::integer,
  case when p_fee_consent then clock_timestamp() end,'fuwu-fees-v1',
  p_payment_method,(q->>'base_price_minor')::integer,q->'addons',(q->>'addons_minor')::integer,note,
  'mesafeli-hizmet-2026-11-24',clock_timestamp(),case when early then clock_timestamp() end,
  jsonb_build_object('provider',provider-'ready','intermediary',intermediary-'ready','exclusions',c.exclusions,'within_withdrawal_period',early)) returning * into o;
 insert into public.order_completion_codes(order_id,code) values(o.id,null) on conflict do nothing;
 if p_payment_method='PAY_AT_DOOR' then
  -- Ödeme beklenmez: randevu hemen kesinleşir; durum tetikleyicileri ustaya ve müşteriye bildirim yazar.
  update public.commerce_orders set status='CONFIRMED',updated_at=now() where id=o.id returning * into o;
 end if;
 return to_jsonb(o);
end $$;

revoke all on function public.commerce_place_order(uuid,timestamptz,uuid,text,uuid,integer,jsonb,text,text,boolean,text,text,boolean) from public,anon,authenticated;
grant execute on function public.commerce_place_order(uuid,timestamptz,uuid,text,uuid,integer,jsonb,text,text,boolean,text,text,boolean) to authenticated;

commit;
