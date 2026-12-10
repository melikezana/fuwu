-- Telefonla hesap (Martı TAG mantığı): numara + SMS kodu = hesap. Şifre yok.
-- 1) SMS koduyla doğrulanan numara profile yazılır (giriş ya da sonradan telefon ekleme). Elle yazılan,
--    doğrulanmamış numara doğrulanmış olanın yerine geçemez.
-- 2) İlk girişte ad soyad ve izinler tek çağrıyla kaydedilir. Kullanım şartları ve ticari ileti (İYS)
--    tercihleri olay olarak saklanır: ne zaman, hangi metin sürümü, hangi kanaldan. Kayıtlar istemciye kapalıdır.
-- 3) SMS gönderim sağlığı (Netgsm) yönetici sistem sağlığı panelinde görünür.
begin;

-- 1) Doğrulanmış numara → profil
create or replace function public.sync_verified_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare digits text := regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g');
begin
  if new.phone_confirmed_at is not null and digits ~ '^[1-9][0-9]{9,14}$'
     and (old.phone_confirmed_at is distinct from new.phone_confirmed_at or old.phone is distinct from new.phone) then
    update public.profiles set phone = '+' || digits where id = new.id and phone is distinct from '+' || digits;
  end if;
  return new;
end $$;
revoke all on function public.sync_verified_phone() from public, anon, authenticated;

drop trigger if exists on_auth_user_phone_verified on auth.users;
create trigger on_auth_user_phone_verified
  after update of phone, phone_confirmed_at on auth.users
  for each row execute function public.sync_verified_phone();

-- Daha önce doğrulanmış numaralar (ör. usta başvurusunda) bir kez eşitlenir.
update public.profiles p set phone = '+' || regexp_replace(u.phone, '[^0-9]', '', 'g')
from auth.users u
where u.id = p.id and u.phone_confirmed_at is not null and regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g') ~ '^[1-9][0-9]{9,14}$'
  and p.phone is distinct from '+' || regexp_replace(u.phone, '[^0-9]', '', 'g');

-- 2) İzin kayıtları
create table public.account_consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('terms', 'marketing')),
  granted boolean not null,
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,40}$'),
  source text not null check (source in ('web', 'ios', 'android')),
  created_at timestamptz not null default now()
);
create index account_consent_events_user_idx on public.account_consent_events(user_id, kind, created_at desc);
alter table public.account_consent_events enable row level security;
revoke all on public.account_consent_events from public, anon, authenticated;
grant all on public.account_consent_events to service_role;
create policy account_consent_events_server_only on public.account_consent_events as restrictive for all to anon, authenticated using (false) with check (false);

-- Oturum sahibinin hesap durumu: ad eksik mi, numara doğrulanmış mı, ticari ileti izni.
create or replace function public.account_profile_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); prof record; confirmed boolean; marketing boolean;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select full_name, phone, role into prof from public.profiles where id = uid;
  select phone_confirmed_at is not null into confirmed from auth.users where id = uid;
  select granted into marketing from public.account_consent_events where user_id = uid and kind = 'marketing' order by created_at desc, id desc limit 1;
  return jsonb_build_object(
    'full_name', nullif(btrim(coalesce(prof.full_name, '')), ''),
    'phone', prof.phone,
    'phone_verified', coalesce(confirmed, false),
    'role', coalesce(prof.role, 'customer'),
    'marketing', coalesce(marketing, false),
    'needs_name', char_length(btrim(coalesce(prof.full_name, ''))) < 2
  );
end $$;
revoke all on function public.account_profile_state() from public, anon;
grant execute on function public.account_profile_state() to authenticated;

-- İlk giriş: ad soyad + kullanım şartları + ticari ileti tercihi tek seferde.
create or replace function public.account_complete_profile(p_full_name text, p_marketing boolean, p_terms_version text, p_source text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  clean text := btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  recent int;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if char_length(clean) < 2 or char_length(clean) > 80 or clean ~ '[0-9<>{}\[\]@#$%^&*=+_|\\/~`"!?;:]' or clean ~ '[[:cntrl:]]' then
    return jsonb_build_object('ok', false, 'error', 'invalid_name');
  end if;
  if coalesce(p_terms_version, '') !~ '^[A-Za-z0-9._-]{1,40}$' or coalesce(p_source, '') not in ('web', 'ios', 'android') then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;
  select count(*) into recent from public.account_consent_events where user_id = uid and created_at > now() - interval '1 hour';
  if recent >= 40 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;

  insert into public.profiles (id, role, full_name) values (uid, 'customer', clean)
  on conflict (id) do update set full_name = excluded.full_name;
  insert into public.account_consent_events (user_id, kind, granted, version, source) values
    (uid, 'terms', true, p_terms_version, p_source),
    (uid, 'marketing', coalesce(p_marketing, false), p_terms_version, p_source);
  return jsonb_build_object('ok', true, 'full_name', clean, 'marketing', coalesce(p_marketing, false));
end $$;
revoke all on function public.account_complete_profile(text, boolean, text, text) from public, anon;
grant execute on function public.account_complete_profile(text, boolean, text, text) to authenticated;

-- Ticari ileti iznini sonradan aç/kapat (Hesabım). Her değişiklik ayrı kayıt.
create or replace function public.account_set_marketing(p_granted boolean, p_source text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); recent int;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_granted is null or coalesce(p_source, '') not in ('web', 'ios', 'android') then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  if not exists (select 1 from public.profiles where id = uid) then return jsonb_build_object('ok', false, 'error', 'invalid_request'); end if;
  select count(*) into recent from public.account_consent_events where user_id = uid and created_at > now() - interval '1 hour';
  if recent >= 40 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  insert into public.account_consent_events (user_id, kind, granted, version, source) values (uid, 'marketing', p_granted, 'toggle', p_source);
  return jsonb_build_object('ok', true, 'marketing', p_granted);
end $$;
revoke all on function public.account_set_marketing(boolean, text) from public, anon;
grant execute on function public.account_set_marketing(boolean, text) to authenticated;

-- 3) SMS gönderim sağlığı
alter table public.operations_health_checks drop constraint if exists operations_health_checks_name_check;
alter table public.operations_health_checks add constraint operations_health_checks_name_check
  check (name in ('supabase','schema','google','iyzico','cron','audit','ai_anthropic','ai_openai','sms'));

commit;
