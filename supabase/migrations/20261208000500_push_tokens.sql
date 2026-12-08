-- Mobil anlık bildirim token'ları (Expo Push). İstemciye tamamen kapalıdır: kayıt ve silme yalnızca
-- sunucudan, oturum sahibinin kendi kimliğiyle yapılır. Token kişisel veri sayılır; hesap silinince
-- ya da cihaz "kayıtlı değil" yanıtı verince silinir. Bildirim içeriği saklanmaz.
begin;

create table public.push_tokens (
 token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
 user_id uuid not null references public.profiles(id) on delete cascade,
 platform text not null check (platform in ('ios','android')),
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens(user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from public, anon, authenticated;
grant all on public.push_tokens to service_role;
create policy push_tokens_server_only on public.push_tokens as restrictive for all to anon, authenticated using (false) with check (false);

commit;
