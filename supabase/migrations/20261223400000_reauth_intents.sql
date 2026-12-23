-- Güven denetimi (23 Aralık 2026) I-01: e-posta yedek doğrulaması amaca bağlanır.
-- Eskiden yalnızca auth.users.last_sign_in_at'ın son 3 dakikada olması yetiyordu (genel giriş zamanı). Artık usta önce
-- "bu sipariş için e-posta doğrulaması yapacağım" niyetini sunucuya bildirir (bu tablo), sonra kodla yeniden giriş
-- yapar; sunucu yeniden girişin niyetten SONRA ve 10 dakika içinde olduğunu, niyetin aynı kullanıcı/sipariş/amaç için
-- olduğunu doğrular ve niyeti tek kullanımlık tüketir. İstemci bu tabloya erişemez (yalnızca service role).
create table if not exists public.trust_reauth_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid not null references public.commerce_orders(id) on delete cascade,
  purpose text not null check (purpose in ('depart','start')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  consumed_at timestamptz
);
create index if not exists trust_reauth_intents_lookup on public.trust_reauth_intents (user_id, order_id, purpose, created_at desc);
alter table public.trust_reauth_intents enable row level security;
revoke all on public.trust_reauth_intents from public, anon, authenticated;
comment on table public.trust_reauth_intents is 'E-posta yedek cihaz onayı niyeti: sipariş + amaç + kullanıcıya bağlı, 10 dk, tek kullanımlık; yalnızca sunucu (service role).';
create policy trust_reauth_intents_server_only on public.trust_reauth_intents as restrictive for all to anon, authenticated using (false) with check (false);
comment on policy trust_reauth_intents_server_only on public.trust_reauth_intents is 'Niyet kayıtları yalnızca sunucu (service role) tarafından yazılır ve okunur.';
create index if not exists trust_reauth_intents_order_idx on public.trust_reauth_intents (order_id);
