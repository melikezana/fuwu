-- FUWU: iki taraflı güvence — yola çıkmadan Face ID ve randevudan 1 saat önce iki tarafa hatırlatma.

-- 1) Yola çıkış doğrulaması (kapıdaki başlangıç doğrulamasından ayrı, tek kullanımlık).
alter table public.webauthn_challenges drop constraint if exists webauthn_challenges_purpose_check;
alter table public.webauthn_challenges add constraint webauthn_challenges_purpose_check check (purpose in ('register','start','depart'));
alter table public.webauthn_challenges drop constraint if exists webauthn_challenges_check;
alter table public.webauthn_challenges add constraint webauthn_challenges_check check ((purpose in ('start','depart')) = (order_id is not null));

create table if not exists public.order_depart_verifications (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 passkey_id uuid not null references public.provider_passkeys(id),
 verified_at timestamptz not null default now(),
 consumed_at timestamptz
);
create index if not exists order_depart_verifications_passkey_idx on public.order_depart_verifications(passkey_id);
alter table public.order_depart_verifications enable row level security;
revoke all on public.order_depart_verifications from anon, authenticated;
create policy order_depart_verifications_server_only on public.order_depart_verifications as restrictive for all to anon,authenticated using (false) with check (false);
comment on policy order_depart_verifications_server_only on public.order_depart_verifications is 'Yola çıkış onayı yalnızca sunucu passkey doğruladıktan sonra yazılır.';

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
 elsif v_pro and o.status='CONFIRMED' and p_status='PROVIDER_ON_THE_WAY' then
  -- Yola çıkış (Martı TAG'deki gibi): usta yola çıkmadan kayıtlı cihazında son 10 dakikada Face ID / parmak izi onayı
  -- vermiş olmalı. İş bir ekip üyesine atanmışsa onay yalnızca o üyenin cihazından gelir. Onay tek kullanımlıktır.
  if not exists(select 1 from public.order_depart_verifications v join public.provider_passkeys k on k.id=v.passkey_id
   left join public.order_crew_assignments a on a.order_id=o.id
   where v.order_id=o.id and v.consumed_at is null and v.verified_at>now()-interval '10 minutes'
   and k.provider_id=o.provider_id and k.revoked_at is null and (a.order_id is null or k.member_id=a.member_id)) then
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

-- 2) Randevudan 1 saat önce hatırlatma: her sipariş için bir kez talep edilir (eşzamanlı çalıştırmada çift bildirim olmaz).
create table if not exists public.order_reminders (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 sent_at timestamptz not null default now()
);
alter table public.order_reminders enable row level security;
revoke all on public.order_reminders from anon, authenticated;
create policy order_reminders_server_only on public.order_reminders as restrictive for all to anon,authenticated using (false) with check (false);

create or replace function public.commerce_claim_due_reminders(p_limit integer default 50)
returns table(order_id uuid, customer_id uuid, provider_user_id uuid, crew_user_id uuid, service_name text, district_name text, starts_at timestamptz)
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
begin
 return query
 with due as (
  select o.id from public.commerce_orders o
  where o.status='CONFIRMED' and o.starts_at > now() and o.starts_at <= now()+interval '60 minutes'
   and o.created_at < now()-interval '10 minutes'
   and not exists(select 1 from public.order_reminders r where r.order_id=o.id)
  order by o.starts_at limit greatest(1,least(coalesce(p_limit,50),200))
 ), claimed as (
  insert into public.order_reminders(order_id) select id from due on conflict do nothing returning order_reminders.order_id
 )
 select o.id, o.customer_id, p.user_id, m.user_id, o.service_name, o.district_name, o.starts_at
 from claimed c join public.commerce_orders o on o.id=c.order_id join public.providers p on p.id=o.provider_id
 left join public.order_crew_assignments a on a.order_id=o.id
 left join public.provider_team_members m on m.id=a.member_id;
end $$;
revoke all on function public.commerce_claim_due_reminders(integer) from public, anon, authenticated;
grant execute on function public.commerce_claim_due_reminders(integer) to service_role;

-- 3) Zamanlayıcı: veritabanı 5 dakikada bir sitenin hatırlatma ucunu çağırır. Uç adresi yalnızca production'da
-- app_settings 'order_reminder_endpoint' anahtarına yazılır; yerel/test ortamlarında boş kalır ve hiçbir istek gitmez.
-- pg_cron/pg_net bulunmayan ortamlarda (düz PostgreSQL testleri) bu bölüm atlanır.
do $do$
begin
 if exists(select 1 from pg_available_extensions where name='pg_net') and exists(select 1 from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_net with schema extensions;
  create extension if not exists pg_cron;
  create or replace function fuwu_private.kick_order_reminders() returns void language plpgsql security definer set search_path='' as $f$
  declare url text;
  begin
   select btrim(value, ' "') into url from public.app_settings where key='order_reminder_endpoint';
   if url is null or url !~ '^https://[a-z0-9.-]+/api/cron/order-reminders$' then return; end if;
   perform net.http_post(url := url, body := '{}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 10000);
  end $f$;
  revoke all on function fuwu_private.kick_order_reminders() from public, anon, authenticated;
  perform cron.unschedule(jobid) from cron.job where jobname='fuwu-order-reminders';
  perform cron.schedule('fuwu-order-reminders', '*/5 * * * *', 'select fuwu_private.kick_order_reminders()');
 end if;
end $do$;
