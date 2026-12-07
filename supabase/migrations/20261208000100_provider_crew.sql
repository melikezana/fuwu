-- Usta ekibi (çırak / kalfa) ve atanan kişinin Face ID'si (Urban Company "atanan kişi = kapıdaki kişi" kalıbı).
-- Usta ekip üyesini davet bağlantısıyla ekler; üye kendi FUWU hesabıyla katılır ve kendi telefonunda Face ID kaydeder.
-- Usta bir siparişi ekip üyesine atayabilir. Atama varsa işe başlama yalnızca o üyenin kayıtlı cihazıyla verilen
-- Face ID / parmak izi onayıyla olur; müşteri gelecek kişinin adını görür.
-- Ekip üyesi yalnızca kendisine atanan siparişte usta tarafının saha adımlarını yapabilir (yola çıktım, konum,
-- kapı kodu, işi bitirdim, mesaj, maskeli arama). Ücret, komisyon, hak ediş ve mağaza ayarlarını göremez/değiştiremez.
-- KVKK: biyometrik veri cihazdan çıkmaz; yalnızca cihazın açık anahtarı ve kullanım zamanı tutulur.
begin;

create table public.provider_team_members (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.providers(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade,
 display_name text not null check (char_length(btrim(display_name)) between 2 and 60),
 status text not null default 'invited' check (status in ('invited','active','removed')),
 invite_hash text unique check (invite_hash is null or invite_hash ~ '^[0-9a-f]{64}$'),
 invite_expires_at timestamptz,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 joined_at timestamptz,
 removed_at timestamptz,
 check (status <> 'active' or user_id is not null),
 check (status <> 'invited' or (invite_hash is not null and invite_expires_at is not null))
);
-- Bir kişi aynı anda yalnızca bir ekipte etkin olabilir.
create unique index provider_team_members_active_user_idx on public.provider_team_members(user_id) where status = 'active';
create index provider_team_members_provider_idx on public.provider_team_members(provider_id);
create index provider_team_members_user_idx on public.provider_team_members(user_id);
create index provider_team_members_created_by_idx on public.provider_team_members(created_by);

alter table public.provider_passkeys add column member_id uuid references public.provider_team_members(id) on delete cascade;
create index provider_passkeys_member_idx on public.provider_passkeys(member_id);

create table public.order_crew_assignments (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 member_id uuid not null references public.provider_team_members(id) on delete cascade,
 assigned_by uuid references auth.users(id) on delete set null,
 assigned_at timestamptz not null default now()
);
create index order_crew_assignments_member_idx on public.order_crew_assignments(member_id);
create index order_crew_assignments_assigned_by_idx on public.order_crew_assignments(assigned_by);

alter table public.provider_team_members enable row level security;
alter table public.order_crew_assignments enable row level security;
revoke all on public.provider_team_members, public.order_crew_assignments from public, anon, authenticated;
grant all on public.provider_team_members, public.order_crew_assignments to service_role;
create policy provider_team_members_server_only on public.provider_team_members as restrictive for all to anon, authenticated using (false) with check (false);
create policy order_crew_assignments_server_only on public.order_crew_assignments as restrictive for all to anon, authenticated using (false) with check (false);

-- Çağıran, bu siparişe atanmış ve ekibinde etkin olan üye mi?
create function fuwu_private.is_order_crew(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists (
  select 1 from public.order_crew_assignments a
  join public.provider_team_members m on m.id = a.member_id
  join public.commerce_orders o on o.id = a.order_id
  where a.order_id = p_order_id and m.user_id = auth.uid() and m.status = 'active' and m.provider_id = o.provider_id)
$$;

-- Konum, kapı kodu, mesaj ve arama fonksiyonları tarafı buradan öğrenir: atanan üye usta tarafıdır.
create or replace function fuwu_private.presence_side(o public.commerce_orders) returns text
language sql stable security definer set search_path = '' as $$
 select case when o.customer_id = auth.uid() then 'customer'
  when exists (select 1 from public.providers p where p.id = o.provider_id and p.user_id = auth.uid()) then 'provider'
  when fuwu_private.is_order_crew(o.id) then 'provider' end
$$;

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
  if not coalesce((st->>'near')::boolean,false) then return jsonb_build_object('error','presence_required'); end if;
  -- Kimlik doğrulaması: son 10 dakikada kayıtlı bir cihazla Face ID / parmak izi onayı.
  -- İş bir ekip üyesine atanmışsa onay yalnızca o üyenin cihazından gelebilir. Bu kontrol kod denemesi sayılmaz.
  if not exists(select 1 from public.order_start_verifications v join public.provider_passkeys k on k.id=v.passkey_id
   left join public.order_crew_assignments a on a.order_id=o.id
   where v.order_id=o.id and v.consumed_at is null and v.verified_at>now()-interval '10 minutes'
   and k.provider_id=o.provider_id and k.revoked_at is null and (a.order_id is null or k.member_id=a.member_id)) then
   return jsonb_build_object('error','face_verification_required');
  end if;
  select * into c from public.order_completion_codes where order_id=o.id for update;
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
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.presence.verified',jsonb_build_object('step','arrival','distance_m',st->'distance_m'));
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

-- Ekip üyesinin sipariş görünümü: ücret/komisyon/hak ediş ve müşteri kimliği yok; iş bitince adres gizlenir.
create function public.crew_order_view(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.commerce_orders; v_name text;
begin
 if auth.uid() is null or not fuwu_private.is_order_crew(p_order_id) then return null; end if;
 select * into o from public.commerce_orders where id = p_order_id;
 if o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','COMPLETED') then return null; end if;
 select m.display_name into v_name from public.order_crew_assignments a join public.provider_team_members m on m.id = a.member_id where a.order_id = o.id;
 return jsonb_build_object(
  'order', (to_jsonb(o) - array['idempotency_key','commission_minor','provider_gross_minor','processor_fee_minor','provider_processor_fee_minor',
    'provider_commission_bps','customer_fee_bps','fee_terms_version','legal_parties'])
   || jsonb_build_object('customer_id', null)
   || case when o.status = 'COMPLETED' then jsonb_build_object('address', '') else '{}'::jsonb end,
  'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'order_id', e.order_id, 'status', e.status, 'created_at', e.created_at) order by e.created_at)
    from public.order_status_events e where e.order_id = o.id), '[]'::jsonb),
  'member_name', v_name);
end $$;

-- Ekip üyesinin kendisine atanan güncel işleri.
create function public.crew_my_orders() returns jsonb
language sql stable security definer set search_path = '' as $$
 select case when auth.uid() is null then null else coalesce((
  select jsonb_agg(jsonb_build_object('id', o.id, 'service_name', o.service_name, 'provider_name', o.provider_name, 'district_name', o.district_name,
   'starts_at', o.starts_at, 'status', o.status) order by o.starts_at)
  from public.order_crew_assignments a
  join public.provider_team_members m on m.id = a.member_id
  join public.commerce_orders o on o.id = a.order_id and o.provider_id = m.provider_id
  where m.user_id = auth.uid() and m.status = 'active' and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS')), '[]'::jsonb) end
$$;

-- Müşteri ve usta için: bu işe kim geliyor? (yalnızca ad ve Face ID hazır mı)
create function public.commerce_order_crew(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.commerce_orders; v_member public.provider_team_members;
begin
 if auth.uid() is null then return null; end if;
 select * into o from public.commerce_orders where id = p_order_id;
 if o.id is null or fuwu_private.presence_side(o) is null then return null; end if;
 select m.* into v_member from public.order_crew_assignments a join public.provider_team_members m on m.id = a.member_id
  where a.order_id = o.id and m.status = 'active' and m.provider_id = o.provider_id;
 if v_member.id is null then return null; end if;
 return jsonb_build_object('name', v_member.display_name,
  'face_ready', exists (select 1 from public.provider_passkeys k where k.member_id = v_member.id and k.revoked_at is null));
end $$;

revoke all on function fuwu_private.is_order_crew(uuid) from public, anon, authenticated;
revoke all on function public.crew_order_view(uuid), public.crew_my_orders(), public.commerce_order_crew(uuid) from public, anon;
grant execute on function public.crew_order_view(uuid), public.crew_my_orders(), public.commerce_order_crew(uuid) to authenticated;

commit;
