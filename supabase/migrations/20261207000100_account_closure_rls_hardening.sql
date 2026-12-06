-- Arka uç sağlamlaştırma:
-- (1) Canlı veritabanında migration dışında (panelden) eklenmiş gevşek RLS politikalarını kaldırır.
--     "with check (true)" ekleme politikaları, oturum açmış herkesin başkası adına ya da atanmış/kabul edilmiş
--     durumda talep ve onaylı usta başvurusu yaratmasına izin veriyordu. Sertleştirilmiş politikalar yerinde kalır.
-- (2) Migration zincirinde olmayan eski (boş, kullanılmayan) tabloların politikalarını satır başına auth.uid()
--     çağırmayacak biçimde yeniler ve yabancı anahtar indekslerini ekler (Supabase danışman uyarıları).
-- (3) Uygulama içi hesap silme (App Store 5.1.1(v), Google Play, KVKK md. 7):
--     public.account_close_self('HESABIMI_SIL') kişisel verileri siler/anonimleştirir. Yasal saklama gerektiren sipariş
--     kaydı yoksa sunucu kimlik kaydını tamamen siler (erase); varsa kimlik kaydı kalıcı olarak kapatılır (retain).
begin;

-- (1) Gevşek ve yinelenen politikalar (zincirde yoklar; yalnızca canlıda varsa kaldırılır).
drop policy if exists "Allow public service requests insert" on public.service_requests;
drop policy if exists "Kullanici talep olusturabilir" on public.service_requests;
drop policy if exists "Kullanici kendi taleplerini gorebilir" on public.service_requests;
drop policy if exists "Allow public provider applications insert" on public.provider_applications;
drop policy if exists "Allow public active approved providers read" on public.providers;
drop policy if exists "Anyone can read approved active providers" on public.providers;
drop policy if exists "Anyone can read districts" on public.districts;
drop policy if exists "Anyone can read service categories" on public.service_categories;

-- (2) Eski tablolar yalnızca canlıda var; zincirde yoksa bu blok hiçbir şey yapmaz.
do $legacy$
begin
 if to_regclass('public.orders') is not null and to_regclass('public.providers') is not null then
  drop policy if exists orders_select_customer on public.orders;
  create policy orders_select_customer on public.orders for select to authenticated
   using (customer_id = (select auth.uid()));
  drop policy if exists orders_select_provider on public.orders;
  create policy orders_select_provider on public.orders for select to authenticated
   using (exists (select 1 from public.providers p where p.id = orders.provider_id and p.user_id = (select auth.uid())));
 end if;
 if to_regclass('public.order_payments') is not null and to_regclass('public.orders') is not null then
  drop policy if exists order_payments_select_customer on public.order_payments;
  create policy order_payments_select_customer on public.order_payments for select to authenticated
   using (exists (select 1 from public.orders o where o.id = order_payments.order_id and o.customer_id = (select auth.uid())));
 end if;
 if to_regclass('public.payouts') is not null then
  drop policy if exists payouts_select_provider on public.payouts;
  create policy payouts_select_provider on public.payouts for select to authenticated
   using (exists (select 1 from public.providers p where p.id = payouts.provider_id and p.user_id = (select auth.uid())));
 end if;
 if to_regclass('public.disputes') is not null and to_regclass('public.orders') is not null then
  drop policy if exists disputes_select_related on public.disputes;
  create policy disputes_select_related on public.disputes for select to authenticated
   using (public.current_user_is_admin() or exists (
    select 1 from public.orders o where o.id = disputes.order_id and (o.customer_id = (select auth.uid())
     or exists (select 1 from public.providers p where p.id = o.provider_id and p.user_id = (select auth.uid())))));
  drop policy if exists disputes_insert_related on public.disputes;
  create policy disputes_insert_related on public.disputes for insert to authenticated
   with check (opened_by_user_id = (select auth.uid()) and status = 'OPEN' and exists (
    select 1 from public.orders o where o.id = disputes.order_id and (o.customer_id = (select auth.uid())
     or exists (select 1 from public.providers p where p.id = o.provider_id and p.user_id = (select auth.uid())))));
  create index if not exists disputes_opened_by_user_id_idx on public.disputes(opened_by_user_id);
  create index if not exists disputes_resolved_by_idx on public.disputes(resolved_by);
 end if;
end
$legacy$;

-- (3) Hesap kapatma.
create table fuwu_private.account_closures (
 user_id uuid primary key,
 mode text not null check (mode in ('erase','retain')),
 closed_at timestamptz not null default now()
);
revoke all on fuwu_private.account_closures from public, anon, authenticated;
comment on table fuwu_private.account_closures is
 'Kapatılan hesapların kaydı (yalnızca kimlik ve tarih). Kişisel veri tutulmaz; kimlik kaydı silinse de iz kalır.';

create function public.account_close_self(p_confirm text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_uid uuid := auth.uid();
 v_role text;
 v_providers uuid[];
 v_active integer;
 v_retain boolean;
 v_col text;
begin
 if v_uid is null then raise exception 'authentication_required' using errcode = '42501'; end if;
 -- Kazara ya da tek bir çağrıyla silinmesin diye açık onay metni gerekir.
 if p_confirm is distinct from 'HESABIMI_SIL' then raise exception 'confirmation_required' using errcode = '22023'; end if;
 select role into v_role from public.profiles where id = v_uid;
 if v_role = 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_account'); end if;
 select coalesce(array_agg(id), '{}') into v_providers from public.providers where user_id = v_uid;

 -- Süren iş varken hesap kapanmaz: önce tamamlanmalı ya da iptal edilmeli.
 select count(*) into v_active from public.commerce_orders o
  where (o.customer_id = v_uid or o.provider_id = any(v_providers))
   and (o.status in ('PENDING_PAYMENT','CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS','REFUND_PENDING','DISPUTED')
    or o.payment_status = 'REFUND_PENDING');
 select v_active + count(*) into v_active from public.service_requests r
  where (r.user_id = v_uid or r.assigned_provider_id = any(v_providers) or r.accepted_provider_id = any(v_providers))
   and r.status in ('assigned','accepted','in_progress','on_the_way','ustaya_yonlendirildi');
 if v_active > 0 then return jsonb_build_object('ok', false, 'error', 'active_orders', 'count', v_active); end if;

 -- Sipariş, fatura ve güven-güvenlik kayıtları yasal süre boyunca saklanır; varsa kimlik kaydı silinmez, kapatılır.
 v_retain := exists (select 1 from public.commerce_orders o where o.customer_id = v_uid or o.provider_id = any(v_providers))
  or exists (select 1 from public.review_submission_receipts where user_id = v_uid)
  or exists (select 1 from public.trust_safety_cases where reporter_id = v_uid)
  or exists (select 1 from public.provider_document_uploads where owner_id = v_uid)
  or exists (select 1 from public.provider_document_versions where owner_id = v_uid)
  or exists (select 1 from public.order_scope_changes where proposed_by = v_uid or decided_by = v_uid)
  or exists (select 1 from public.launch_interest where user_id = v_uid);

 -- Bekleyen eski talepler iptal edilir.
 update public.service_requests set status = 'cancelled',
  emergency_status = case when urgency_type = 'emergency' then 'cancelled' else emergency_status end
  where user_id = v_uid and status = 'pending';

 -- Kolaylık verileri ve yapay zekâ sohbetleri silinir.
 delete from public.customer_addresses where customer_id = v_uid;
 delete from public.customer_favorite_providers where customer_id = v_uid;
 delete from public.ai_analyses where user_id = v_uid;
 delete from public.ai_messages where user_id = v_uid;
 delete from public.ai_conversations where user_id = v_uid;
 delete from public.notifications where user_id = v_uid or recipient_user_id = v_uid;
 delete from fuwu_private.provider_base_location where provider_id = any(v_providers);

 -- Usta profili yayından kalkar; tanıtım içeriği silinir. Ödeme ve vergi bilgisi yalnızca saklama gerekmiyorsa silinir.
 delete from public.provider_gallery_images where provider_id = any(v_providers);
 update public.providers set is_active = false, availability = 'çevrimdışı', description = null, whatsapp = null,
  profile_image_url = null, profile_image_path = null, gallery_preview_url = null,
  legal_name = case when v_retain then legal_name end, tax_office = case when v_retain then tax_office end,
  payout_iban = case when v_retain then payout_iban end, tax_identity_number = case when v_retain then tax_identity_number end,
  payout_address = case when v_retain then payout_address end
  where id = any(v_providers);
 -- Canlıda zincir dışı eklenmiş eski kimlik/IBAN sütunları varsa onlar da temizlenir.
 if not v_retain then
  for v_col in select column_name from information_schema.columns
   where table_schema = 'public' and table_name = 'providers' and column_name in ('iban','tax_number','identity_number') loop
   execute format('update public.providers set %I = null where id = any($1)', v_col) using v_providers;
  end loop;
 end if;

 update public.profiles set full_name = 'Silinmiş kullanıcı', phone = null, avatar_url = null where id = v_uid;

 insert into fuwu_private.account_closures(user_id, mode)
  values (v_uid, case when v_retain then 'retain' else 'erase' end)
  on conflict (user_id) do update set mode = excluded.mode, closed_at = now();
 insert into public.audit_logs(actor_user_id, entity_type, entity_id, action, metadata)
  values (v_uid, 'profile', v_uid, 'account.closed', jsonb_build_object('mode', case when v_retain then 'retain' else 'erase' end));

 return jsonb_build_object('ok', true, 'mode', case when v_retain then 'retain' else 'erase' end);
end
$$;
revoke all on function public.account_close_self(text) from public, anon;
grant execute on function public.account_close_self(text) to authenticated;
comment on function public.account_close_self(text) is
 'Çağıranın hesabını kapatır: süren iş yoksa kişisel verileri siler/anonimleştirir ve erase|retain döner.';

commit;
