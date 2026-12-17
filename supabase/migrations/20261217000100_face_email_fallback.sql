-- FUWU: Face ID yedek yolu. Passkey desteklemeyen telefon/tarayıcıda (WhatsApp/Instagram içi tarayıcı, ekran kilidi kapalı)
-- usta yola çıkamıyordu. Aynı hesabın e-posta koduyla taze yeniden girişi (sunucu auth.users.last_sign_in_at ile doğrular)
-- cihaz onayı olarak kaydedilir. Passkey yine birincil yoldur; yedek yol denetim kaydında ayrı görünür.

alter table public.order_depart_verifications alter column passkey_id drop not null;
alter table public.order_depart_verifications add column if not exists method text not null default 'passkey' check (method in ('passkey','email'));
alter table public.order_depart_verifications add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.order_depart_verifications drop constraint if exists order_depart_verifications_method_check;
alter table public.order_depart_verifications add constraint order_depart_verifications_method_check check ((method='passkey' and passkey_id is not null) or (method='email' and user_id is not null));
create index if not exists order_depart_verifications_user_idx on public.order_depart_verifications(user_id);

alter table public.order_start_verifications alter column passkey_id drop not null;
alter table public.order_start_verifications add column if not exists method text not null default 'passkey' check (method in ('passkey','email'));
alter table public.order_start_verifications add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.order_start_verifications drop constraint if exists order_start_verifications_method_check;
alter table public.order_start_verifications add constraint order_start_verifications_method_check check ((method='passkey' and passkey_id is not null) or (method='email' and user_id is not null));
create index if not exists order_start_verifications_user_idx on public.order_start_verifications(user_id);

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
  update public.commerce_orders set cancelled_by='customer' where id=o.id;
 elsif p_status='CANCELLED' and p.user_id=auth.uid() and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY') then
  -- FUWU Rescue: usta (profil sahibi; ekip üyesi değil) gelemeyecekse işi başlamadan iptal eder; müşteri ücretsiz başka usta seçer. Kayıt tutulur
  -- (usta profilinde iptal sayısı admin tarafından izlenir); ödenmiş sipariş iadeye düşer.
  if o.payment_status='PAID' then next_status:='REFUND_PENDING'; end if;
  update public.commerce_orders set cancelled_by='provider' where id=o.id;
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.provider.cancelled',jsonb_build_object('status',o.status,'starts_at',o.starts_at));
 elsif p_status='DISPUTED' and o.customer_id=auth.uid() and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED') then null;
 elsif v_pro and o.status='CONFIRMED' and p_status='PROVIDER_ON_THE_WAY' then
  -- Yola çıkış (Martı TAG'deki gibi): usta yola çıkmadan kayıtlı cihazında son 10 dakikada Face ID / parmak izi onayı
  -- vermiş olmalı. İş bir ekip üyesine atanmışsa onay yalnızca o üyenin cihazından gelir. Onay tek kullanımlıktır.
  -- Passkey yoksa (uygulama-içi tarayıcı, ekran kilidi kapalı telefon) aynı hesabın e-posta koduyla taze yeniden girişi
  -- cihaz onayı sayılır (method='email'); onayı veren kişi ustanın kendisi ya da işe atanan ekip üyesi olmalıdır.
  if not exists(select 1 from public.order_depart_verifications v
   left join public.provider_passkeys k on k.id=v.passkey_id
   left join public.order_crew_assignments a on a.order_id=o.id
   left join public.provider_team_members m on m.id=a.member_id
   where v.order_id=o.id and v.consumed_at is null and v.verified_at>now()-interval '10 minutes'
   and ((v.method='passkey' and k.provider_id=o.provider_id and k.revoked_at is null and (a.order_id is null or k.member_id=a.member_id))
     or (v.method='email' and v.user_id=auth.uid() and (a.order_id is null or m.user_id=auth.uid())))) then
   return jsonb_build_object('error','face_verification_required');
  end if;
  update public.order_depart_verifications set consumed_at=now() where order_id=o.id;
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.depart.verified','{}');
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
  if not exists(select 1 from public.order_start_verifications v
   left join public.provider_passkeys k on k.id=v.passkey_id
   left join public.order_crew_assignments a on a.order_id=o.id
   left join public.provider_team_members m on m.id=a.member_id
   where v.order_id=o.id and v.consumed_at is null and v.verified_at>now()-interval '10 minutes'
   and ((v.method='passkey' and k.provider_id=o.provider_id and k.revoked_at is null and (a.order_id is null or k.member_id=a.member_id))
     or (v.method='email' and v.user_id=auth.uid() and (a.order_id is null or m.user_id=auth.uid())))) then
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
 return jsonb_build_object('status',next_status,'cancelled_by',(select cancelled_by from public.commerce_orders where id=o.id));
end $$;

-- Admin: ustaların iptal sayısı (son 90 gün) — sık iptal eden usta yayın incelemesine alınır.
create or replace function public.admin_provider_cancellations(p_days integer default 90)
returns table(provider_id uuid, provider_name text, cancelled integer, completed integer)
language plpgsql stable security definer set search_path = '' as $$
declare days integer := least(greatest(coalesce(p_days,90),1),365);
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
 return query
 select p.id, p.name,
  (select count(*)::int from public.commerce_orders o where o.provider_id=p.id and o.cancelled_by='provider' and o.updated_at >= now() - make_interval(days => days)),
  (select count(*)::int from public.commerce_orders o where o.provider_id=p.id and o.status='COMPLETED' and o.service_completed_at >= now() - make_interval(days => days))
 from public.providers p
 where exists(select 1 from public.commerce_orders o where o.provider_id=p.id and o.cancelled_by='provider')
 order by 3 desc limit 50;
end $$;
revoke all on function public.admin_provider_cancellations(integer) from public, anon, authenticated;
grant execute on function public.admin_provider_cancellations(integer) to authenticated, service_role;
