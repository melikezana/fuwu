-- FUWU Home: müşterinin isteğe bağlı bakım hatırlatmaları (tamamlanmış hizmetten, ay cinsinden). Konut verisi toplanmaz.
create table if not exists public.home_maintenance_reminders (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 months integer not null check (months between 1 and 24),
 remind_at timestamptz not null,
 sent_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists home_maintenance_reminders_due_idx on public.home_maintenance_reminders(remind_at) where sent_at is null;
create index if not exists home_maintenance_reminders_user_idx on public.home_maintenance_reminders(user_id);
alter table public.home_maintenance_reminders enable row level security;
revoke all on public.home_maintenance_reminders from anon, authenticated;
-- Production'daki varsayılan ayrıcalıklar insert/update/delete vermiş olsa da yalnızca okuma kalır; yazma yalnızca home_reminder_set ile.
grant select on public.home_maintenance_reminders to authenticated;
create policy home_reminders_own_read on public.home_maintenance_reminders for select to authenticated using (user_id = (select auth.uid()));

-- Müşteri kendi tamamlanmış siparişi için hatırlatma kurar ya da kaldırır (p_months null = kaldır).
create or replace function public.home_reminder_set(p_order_id uuid, p_months integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.commerce_orders;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id and customer_id=auth.uid() and status='COMPLETED';
 if o.id is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if p_months is null then
  delete from public.home_maintenance_reminders where order_id=o.id and user_id=auth.uid();
  return jsonb_build_object('ok',true,'months',null);
 end if;
 if p_months < 1 or p_months > 24 then return jsonb_build_object('error','invalid_selection'); end if;
 insert into public.home_maintenance_reminders(order_id,user_id,months,remind_at)
  values(o.id,auth.uid(),p_months,coalesce(o.service_completed_at,o.updated_at)+make_interval(months=>p_months))
  on conflict(order_id) do update set months=excluded.months,remind_at=excluded.remind_at,sent_at=null;
 return jsonb_build_object('ok',true,'months',p_months);
end $$;
revoke all on function public.home_reminder_set(uuid,integer) from public, anon;
grant execute on function public.home_reminder_set(uuid,integer) to authenticated, service_role;

-- Zamanlayıcı: vadesi gelen hatırlatmalar bir kez talep edilir (service_role), site bildirim gönderir.
create or replace function public.commerce_claim_due_maintenance_reminders(p_limit integer default 100)
returns table(order_id uuid, user_id uuid, service_name text, provider_id uuid)
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
begin
 return query
 with due as (
  select r.order_id from public.home_maintenance_reminders r where r.sent_at is null and r.remind_at <= now()
  order by r.remind_at limit greatest(1,least(coalesce(p_limit,100),500)) for update skip locked
 ), claimed as (update public.home_maintenance_reminders r set sent_at=now() from due where r.order_id=due.order_id returning r.order_id, r.user_id)
 select c.order_id, c.user_id, o.service_name, o.provider_id from claimed c join public.commerce_orders o on o.id=c.order_id;
end $$;
revoke all on function public.commerce_claim_due_maintenance_reminders(integer) from public, anon, authenticated;
grant execute on function public.commerce_claim_due_maintenance_reminders(integer) to service_role;

do $do$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') and exists(select 1 from pg_extension where extname='pg_net') then
  create or replace function fuwu_private.kick_maintenance_reminders() returns void language plpgsql security definer set search_path='' as $f$
  declare url text;
  begin
   select btrim(value, ' "') into url from public.app_settings where key='order_reminder_endpoint';
   if url is null or url !~ '^https://[a-z0-9.-]+/api/cron/order-reminders$' then return; end if;
   url := replace(url, '/api/cron/order-reminders', '/api/cron/maintenance-reminders');
   perform net.http_post(url := url, body := '{}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 10000);
  end $f$;
  revoke all on function fuwu_private.kick_maintenance_reminders() from public, anon, authenticated;
  perform cron.unschedule(jobid) from cron.job where jobname='fuwu-maintenance-reminders';
  -- Her gün 09:30 İstanbul (06:30 UTC).
  perform cron.schedule('fuwu-maintenance-reminders', '30 6 * * *', 'select fuwu_private.kick_maintenance_reminders()');
 end if;
end $do$;
