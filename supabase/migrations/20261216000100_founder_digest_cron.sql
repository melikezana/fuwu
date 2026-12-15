-- Kurucu sabah özeti: her gün 09:00 İstanbul (06:00 UTC) site /api/cron/founder-digest'i çağırır; site adminlere zil + anlık bildirim gönderir.
do $do$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') and exists(select 1 from pg_extension where extname='pg_net') then
  create or replace function fuwu_private.kick_founder_digest() returns void language plpgsql security definer set search_path='' as $f$
  declare url text;
  begin
   select btrim(value, ' "') into url from public.app_settings where key='order_reminder_endpoint';
   if url is null or url !~ '^https://[a-z0-9.-]+/api/cron/order-reminders$' then return; end if;
   url := replace(url, '/api/cron/order-reminders', '/api/cron/founder-digest');
   perform net.http_post(url := url, body := '{}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 10000);
  end $f$;
  revoke all on function fuwu_private.kick_founder_digest() from public, anon, authenticated;
  perform cron.unschedule(jobid) from cron.job where jobname='fuwu-founder-digest';
  perform cron.schedule('fuwu-founder-digest', '0 6 * * *', 'select fuwu_private.kick_founder_digest()');
 end if;
end $do$;
