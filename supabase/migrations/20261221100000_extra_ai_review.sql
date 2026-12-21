-- Ek iş (kapıda çıkan iş) için Fuwi kontrolü: fotoğraf, fiyat makullüğü, kapsam dışı uyarısı.
-- Sütunlar yalnızca sunucu (service role) tarafından yazılır; taraflar RLS ile okur. Para akışı değişmez:
-- ek iş yine müşteri onayı olmadan tutara eklenmez (commerce_order_extras_minor aynen korunur).
alter table public.order_scope_changes
  add column if not exists photo_path text check (photo_path is null or length(photo_path) <= 200),
  add column if not exists ai_review jsonb check (ai_review is null or pg_column_size(ai_review) <= 4000),
  add column if not exists flagged boolean not null default false;

comment on column public.order_scope_changes.ai_review is 'Fuwi ek iş kontrolü: {verdict, customerNote, providerNote, priceBandMinor, source, photoChecked}. Sadece sunucu yazar.';
comment on column public.order_scope_changes.flagged is 'Fiyat yüksek ya da kapsam dışı görünüyor: admin bildirimi gitti; müşteri uyarı görür.';

-- Admin: işaretli ek işleri hızlı listelemek için.
create index if not exists scope_flagged on public.order_scope_changes(created_at desc) where flagged;

-- Fotoğraflar: özel kova. Okuma/yazma yalnızca sunucudan (service role); istemci için storage politikası yok.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-extra-photos', 'order-extra-photos', false, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
