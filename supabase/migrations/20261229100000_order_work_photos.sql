-- İş fotoğrafları (kurucu isteği, 29 Aralık): usta işe başlarken en fazla 2, bitirirken en fazla 2 fotoğraf çeker,
-- tek cümle not yazar; müşteri bitişte fotoğrafları görüp "Hizmeti onayla" der. Anlaşmazlığı azaltır, güven verir.
-- KVKK: ev içi fotoğraf kişisel veri içerebilir → müşteri ÖNCEDEN bilgilendirilir ve açık izin verir; izin yoksa
-- yükleme kapalıdır. Fotoğraflar özel kovada, 30 gün sonra silinir (expires_at + cron). Taraflar yalnızca imzalı,
-- 10 dakikalık bağlantıyla görür. Tablolar istemciye kapalıdır (restrictive politika); yazma/okuma yalnızca sunucu
-- (service role) üzerinden ve tarafın kimliği doğrulanarak yapılır (API: /api/commerce/orders/[id]/photos).

create table if not exists public.order_work_log (
  order_id uuid primary key references public.commerce_orders(id) on delete cascade,
  -- Müşterinin fotoğraf izni (açık rıza). Geri alınırsa revoked_at dolar; mevcut fotoğraflar hemen silinir.
  photo_consent_at timestamptz,
  photo_consent_by uuid references auth.users(id) on delete set null,
  photo_consent_revoked_at timestamptz,
  -- Ustanın tek cümle iş notu ("Batarya değişti, sızıntı testi yapıldı").
  note text check (note is null or char_length(note) between 3 and 140),
  note_by uuid references auth.users(id) on delete set null,
  note_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists order_work_log_consent_by_idx on public.order_work_log (photo_consent_by);
create index if not exists order_work_log_note_by_idx on public.order_work_log (note_by);
comment on table public.order_work_log is 'Sipariş iş kaydı: müşteri fotoğraf izni ve ustanın tek cümle notu. Yalnızca sunucu yazar/okur.';

create table if not exists public.order_work_photos (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.commerce_orders(id) on delete cascade,
  phase text not null check (phase in ('start','finish')),
  storage_path text not null check (char_length(storage_path) <= 200),
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  -- 30 gün sonra silinir (KVKK saklama sınırı); cron commerce-expiry temizler.
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists order_work_photos_order_idx on public.order_work_photos (order_id, phase);
create index if not exists order_work_photos_uploaded_by_idx on public.order_work_photos (uploaded_by);
create index if not exists order_work_photos_expires_idx on public.order_work_photos (expires_at);
comment on table public.order_work_photos is 'İş başı/bitişi fotoğrafları: faz başına en fazla 2 (sunucu sınırlar), 30 gün saklanır, yalnızca taraflar imzalı bağlantıyla görür.';

alter table public.order_work_log enable row level security;
alter table public.order_work_photos enable row level security;
revoke all on public.order_work_log from public, anon, authenticated;
revoke all on public.order_work_photos from public, anon, authenticated;
create policy order_work_log_server_only on public.order_work_log as restrictive for all to anon, authenticated using (false) with check (false);
create policy order_work_photos_server_only on public.order_work_photos as restrictive for all to anon, authenticated using (false) with check (false);
comment on policy order_work_log_server_only on public.order_work_log is 'İstemci doğrudan okuyamaz/yazamaz; API tarafı kimliğini doğrulayıp service role ile çalışır.';
comment on policy order_work_photos_server_only on public.order_work_photos is 'İstemci doğrudan okuyamaz/yazamaz; fotoğraflar imzalı bağlantıyla verilir.';

-- Özel kova: istemci için storage politikası yok; yükleme ve imzalama yalnızca sunucu.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-work-photos', 'order-work-photos', false, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
