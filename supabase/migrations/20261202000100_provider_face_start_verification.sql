-- Usta Face ID / parmak izi doğrulaması (WebAuthn "passkey"), Martı TAG kalıbı.
-- Usta "hizmete başladım" demeden önce, profiline kayıtlı cihazlardan biriyle yüz veya parmak izi onayı verir.
-- Bir usta profiline birden fazla cihaz (ekipteki her usta kendi telefonu) eklenebilir; herhangi biri onay verebilir.
-- KVKK: yüz/parmak izi verisi cihazdan hiç çıkmaz. FUWU yalnızca cihazın açık anahtarını ve kullanım zamanını saklar;
-- imza doğrulaması sunucuda (service_role) yapılır, istemci bu tablolara doğrudan erişemez.
begin;

create table public.provider_passkeys (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.providers(id) on delete cascade,
 credential_id text not null unique check(credential_id ~ '^[A-Za-z0-9_-]+$' and char_length(credential_id) between 16 and 1366),
 public_key text not null check(public_key ~ '^[A-Za-z0-9_-]+$' and char_length(public_key) between 16 and 4096),
 counter bigint not null default 0 check(counter>=0),
 transports text[] not null default '{}',
 device_type text check(device_type in ('singleDevice','multiDevice')),
 label text not null check(char_length(btrim(label)) between 2 and 60),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 last_used_at timestamptz,
 revoked_at timestamptz
);
create index provider_passkeys_provider_idx on public.provider_passkeys(provider_id);
create index provider_passkeys_created_by_idx on public.provider_passkeys(created_by);

-- Tek kullanımlık WebAuthn sınamaları: 5 dakika geçerli, kullanılınca kapanır (tekrar oynatma engeli).
create table public.webauthn_challenges (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 provider_id uuid not null references public.providers(id) on delete cascade,
 purpose text not null check(purpose in ('register','start')),
 order_id uuid references public.commerce_orders(id) on delete cascade,
 challenge text not null unique check(challenge ~ '^[A-Za-z0-9_-]{32,128}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '5 minutes',
 used_at timestamptz,
 check((purpose='start')=(order_id is not null))
);
create index webauthn_challenges_lookup_idx on public.webauthn_challenges(user_id,purpose,created_at desc);
create index webauthn_challenges_provider_idx on public.webauthn_challenges(provider_id);
create index webauthn_challenges_order_idx on public.webauthn_challenges(order_id);

-- İşe başlama onayı: 10 dakika geçerli, kapı kodu doğrulanınca tüketilir.
create table public.order_start_verifications (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 passkey_id uuid not null references public.provider_passkeys(id) on delete cascade,
 verified_at timestamptz not null default now(),
 consumed_at timestamptz
);
create index order_start_verifications_passkey_idx on public.order_start_verifications(passkey_id);

alter table public.provider_passkeys enable row level security;
alter table public.webauthn_challenges enable row level security;
alter table public.order_start_verifications enable row level security;
revoke all on public.provider_passkeys,public.webauthn_challenges,public.order_start_verifications from public,anon,authenticated;
grant all on public.provider_passkeys,public.webauthn_challenges,public.order_start_verifications to service_role;
create policy provider_passkeys_server_only on public.provider_passkeys as restrictive for all to anon,authenticated using (false) with check (false);
create policy webauthn_challenges_server_only on public.webauthn_challenges as restrictive for all to anon,authenticated using (false) with check (false);
create policy order_start_verifications_server_only on public.order_start_verifications as restrictive for all to anon,authenticated using (false) with check (false);
comment on policy provider_passkeys_server_only on public.provider_passkeys is 'Face ID cihazları yalnızca sunucu (service_role) üzerinden; imza doğrulaması Node tarafında.';
comment on policy webauthn_challenges_server_only on public.webauthn_challenges is 'Tek kullanımlık sınamalar yalnızca sunucuda.';
comment on policy order_start_verifications_server_only on public.order_start_verifications is 'İşe başlama onayı yalnızca sunucu doğruladıktan sonra yazılır.';

-- Sipariş geçişleri: 20261201000100 sürümü aynen, işe başlamaya Face ID onayı eklendi.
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
  -- Usta kimlik doğrulaması: profildeki kayıtlı cihazlardan biriyle son 10 dakikada Face ID / parmak izi onayı.
  -- Bu kontrol de kod denemesi sayılmaz.
  if not exists(select 1 from public.order_start_verifications v join public.provider_passkeys k on k.id=v.passkey_id
   where v.order_id=o.id and v.consumed_at is null and v.verified_at>now()-interval '10 minutes'
   and k.provider_id=o.provider_id and k.revoked_at is null) then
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

commit;
