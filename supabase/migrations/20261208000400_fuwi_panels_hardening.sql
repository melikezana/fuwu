-- Fuwi panelleri ve güvenlik sıkılaştırması.
-- (1) Müşteriye "usta gelmeden önce" hazırlık kartı: siparişin hizmet kapsamından ve müşterinin notundan
--     bir kez üretilir, sunucuda saklanır. Kimlik, telefon, adres ya da konum içermez. İstemciye kapalıdır;
--     yalnızca sunucu (service_role), siparişin müşterisi olduğunu doğruladıktan sonra okur/yazar.
-- (2) Canlı veritabanında migration dışında oluşmuş (drift), hiçbir politika ya da fonksiyonun kullanmadığı
--     SECURITY DEFINER yardımcıları anon/public tarafından RPC ile çağrılabiliyordu; bayrak ve ilişki
--     sorgulamaya izin veriyorlardı. Silinmez (geri alınabilir kalsın), yalnızca çalıştırma izni kaldırılır.
--     notify_eligible_providers_for_request zaten admin kontrolü yapar; anon izni savunma derinliği için kalkar.
begin;

create table public.order_customer_guides (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
 guide jsonb not null check (jsonb_typeof(guide) = 'object' and pg_column_size(guide) <= 8192),
 created_at timestamptz not null default now()
);
alter table public.order_customer_guides enable row level security;
revoke all on public.order_customer_guides from public, anon, authenticated;
grant all on public.order_customer_guides to service_role;
create policy order_customer_guides_server_only on public.order_customer_guides as restrictive for all to anon, authenticated using (false) with check (false);

do $$
declare
  fn regprocedure;
begin
  fn := to_regprocedure('public.provider_publication_flags_are_unchanged(uuid,boolean,boolean)');
  if fn is not null then execute format('revoke execute on function %s from public, anon, authenticated', fn); end if;
  fn := to_regprocedure('public.review_provider_is_unchanged(uuid,uuid)');
  if fn is not null then execute format('revoke execute on function %s from public, anon, authenticated', fn); end if;
  fn := to_regprocedure('public.notify_eligible_providers_for_request(uuid)');
  if fn is not null then execute format('revoke execute on function %s from public, anon', fn); end if;
end $$;

commit;
