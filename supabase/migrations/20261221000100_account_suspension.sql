-- FUWU: hesap askıya alma (müşteri ya da usta). Admin kararı; veritabanı seviyesinde uygulanır:
-- askıdaki kullanıcı sipariş veremez, sipariş durumunu değiştiremez, mesaj gönderemez; askıdaki ustanın profili yayından düşer.
-- Kullanıcı verisi silinmez; askı kaldırılınca her şey geri gelir. Her karar denetim kaydına yazılır.

alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 300);
create index if not exists profiles_suspended_idx on public.profiles(suspended_at) where suspended_at is not null;

create or replace function fuwu_private.is_suspended(p_user_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select suspended_at is not null from public.profiles where id=p_user_id), false)
$$;
revoke all on function fuwu_private.is_suspended(uuid) from public, anon, authenticated;

-- Tetikleyici: oturumdaki kullanıcı askıdaysa yazma reddedilir. Service role / cron (auth.uid() null) etkilenmez.
create or replace function fuwu_private.block_suspended() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and fuwu_private.is_suspended(auth.uid()) then
  raise exception 'account_suspended' using errcode='42501';
 end if;
 return coalesce(new, old);
end $$;
revoke all on function fuwu_private.block_suspended() from public, anon, authenticated;

drop trigger if exists block_suspended_orders on public.commerce_orders;
create trigger block_suspended_orders before insert or update on public.commerce_orders for each row execute function fuwu_private.block_suspended();
drop trigger if exists block_suspended_messages on public.order_messages;
create trigger block_suspended_messages before insert on public.order_messages for each row execute function fuwu_private.block_suspended();
drop trigger if exists block_suspended_reviews on public.reviews;
create trigger block_suspended_reviews before insert or update on public.reviews for each row execute function fuwu_private.block_suspended();
drop trigger if exists block_suspended_applications on public.provider_applications;
create trigger block_suspended_applications before insert on public.provider_applications for each row execute function fuwu_private.block_suspended();

-- Askıdaki ustanın profili herkese açık listede ve satın almada görünmez.
create or replace function public.provider_is_published(p_provider_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.providers p join public.provider_publication_reviews q on q.provider_id=p.id
 where p.id=p_provider_id and p.is_active and p.is_approved and q.status='approved' and q.record_kind='real'
 and p.id not in (select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,13) n)
 and q.fingerprint=public.provider_content_fingerprint(p)
 and not fuwu_private.is_suspended(p.user_id))
$$;

-- Admin: askıya al / kaldır. Admin hesabı askıya alınamaz; neden zorunlu.
create or replace function public.admin_set_suspension(p_user_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target public.profiles; reason text := nullif(btrim(coalesce(p_reason,'')),'');
begin
 if (select auth.uid()) is null or not public.current_user_is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
 select * into target from public.profiles where id=p_user_id for update;
 if target.id is null then return jsonb_build_object('error','not_found'); end if;
 if target.role='admin' then return jsonb_build_object('error','cannot_suspend_admin'); end if;
 if reason is null then
  update public.profiles set suspended_at=null, suspended_reason=null, updated_at=now() where id=target.id;
  insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'user',target.id,'admin.user.unsuspended','{}');
  return jsonb_build_object('ok',true,'suspended',false);
 end if;
 if char_length(reason) > 300 then return jsonb_build_object('error','invalid_selection'); end if;
 update public.profiles set suspended_at=now(), suspended_reason=reason, updated_at=now() where id=target.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'user',target.id,'admin.user.suspended',jsonb_build_object('reason',reason));
 return jsonb_build_object('ok',true,'suspended',true);
end $$;
revoke all on function public.admin_set_suspension(uuid,text) from public, anon, authenticated;
grant execute on function public.admin_set_suspension(uuid,text) to authenticated, service_role;
