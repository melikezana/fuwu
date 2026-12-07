-- Fuwi sipariş yardımcıları (Angi "AI Helper" / Thumbtack özet kalıbı):
-- (1) Ustaya iş özeti: müşterinin notu, yanına alacakları, kapıda soracakları. Aynı girdi için bir kez üretilir.
-- (2) Sipariş mesajı çevirisi: karşı tarafın yazdığı mesaj okuyanın diline (tr/en/ar/ru) çevrilir, bir kez saklanır.
-- Her iki tablo da istemciye kapalıdır; yalnızca sunucu (service_role), taraf kontrolünden sonra okur/yazar.
-- Sipariş ya da mesaj silinince birlikte silinir. Kimlik, telefon veya konum içermez.
begin;

create table public.order_ai_briefs (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
 brief jsonb not null check (jsonb_typeof(brief) = 'object' and pg_column_size(brief) <= 8192),
 created_at timestamptz not null default now()
);

create table public.order_message_translations (
 message_id uuid not null references public.order_messages(id) on delete cascade,
 lang text not null check (lang in ('tr','en','ar','ru')),
 body text not null check (char_length(body) between 1 and 2000),
 created_at timestamptz not null default now(),
 primary key (message_id, lang)
);

alter table public.order_ai_briefs enable row level security;
alter table public.order_message_translations enable row level security;
revoke all on public.order_ai_briefs, public.order_message_translations from public, anon, authenticated;
grant all on public.order_ai_briefs, public.order_message_translations to service_role;
create policy order_ai_briefs_server_only on public.order_ai_briefs as restrictive for all to anon, authenticated using (false) with check (false);
create policy order_message_translations_server_only on public.order_message_translations as restrictive for all to anon, authenticated using (false) with check (false);

commit;
