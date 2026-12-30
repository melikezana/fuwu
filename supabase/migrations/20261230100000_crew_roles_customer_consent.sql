-- Ekip rolleri, yetkinlik ve müşteri onaylı kişi değişimi (kurucu komutu, 30 Aralık).
--
-- 1) Her ekip üyesinin rolü vardır: usta / çırak / yardımcı. Çırak ve yardımcı, yetkinliği (ana ustanın işaretlediği
--    kategori) yoksa tek başına işe gönderilemez. Elektrik ve doğalgaz/kombi gibi tehlikeli işler, rol ne olursa olsun
--    yetkinlik ister (6331 sayılı Kanun + Mesleki Yeterlilik Belgesi zorunluluğu; MYK). Kurallar sunucuda (team.ts).
-- 2) Reşit olmayan kişi bağımsız iş alamaz: üye ekibe katılırken 18 yaşından büyük olduğunu beyan eder
--    (adult_attested_at). Doğum tarihi saklanmaz (veri minimizasyonu); beyan yoksa atama yapılmaz.
-- 3) Müşteri, gelecek kişiyi ÖNCEDEN onaylar: atama "pending" doğar, müşteri onaylayınca "approved" olur; reddederse
--    atama silinir ve ana usta kendisi gider. Onaylanmamış üye siparişi göremez, yola çıkamaz, kapı kodu alamaz
--    (is_order_crew yalnızca approved atamayı tanır). Habersiz kişi değişimi böylece imkânsızdır.

alter table public.provider_team_members
  add column if not exists role text not null default 'usta' check (role in ('usta','cirak','yardimci')),
  add column if not exists adult_attested_at timestamptz,
  add column if not exists qualified_categories text[] not null default '{}';
comment on column public.provider_team_members.role is 'usta: tek başına gidebilir; cirak/yardimci: yalnızca yetkinliği işaretli kategoride tek başına gider.';
comment on column public.provider_team_members.adult_attested_at is 'Üyenin 18 yaşından büyük olduğuna dair kendi beyanı (katılırken). Yoksa işe atanamaz.';
comment on column public.provider_team_members.qualified_categories is 'Ana ustanın işaretlediği kategori slug''ları (MYK belgesi / yetkinlik). Tehlikeli kategoriler için zorunlu.';

alter table public.order_crew_assignments
  add column if not exists customer_decision text not null default 'pending' check (customer_decision in ('pending','approved','rejected')),
  add column if not exists customer_decided_at timestamptz;
comment on column public.order_crew_assignments.customer_decision is 'Müşterinin gelecek kişiye kararı. Yalnızca approved atama işe gidebilir.';

-- Önceki (bu migration''dan önce yapılmış) atamalar müşteriye zaten bildirilmişti; onları onaylı say ki iş aksamasın.
update public.order_crew_assignments set customer_decision = 'approved', customer_decided_at = assigned_at where customer_decision = 'pending';

-- Çağıran, bu siparişe atanmış, MÜŞTERİNİN ONAYLADIĞI ve ekibinde etkin olan üye mi?
create or replace function fuwu_private.is_order_crew(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists (
  select 1 from public.order_crew_assignments a
  join public.provider_team_members m on m.id = a.member_id
  join public.commerce_orders o on o.id = a.order_id
  where a.order_id = p_order_id and a.customer_decision = 'approved'
    and m.user_id = auth.uid() and m.status = 'active' and m.provider_id = o.provider_id)
$$;

-- Müşteri ve usta için: bu işe kim geliyor? Ad, rol, cihaz doğrulaması (Face ID), yetişkin beyanı ve müşteri kararı.
-- Rol etiketi müşteriye şeffaflık içindir; kimlik doğrulama (cihaz) ile mesleki yeterlilik ayrı gösterilir.
create or replace function public.commerce_order_crew(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.commerce_orders; v_member public.provider_team_members; v_assign public.order_crew_assignments; v_slug text;
begin
 if auth.uid() is null then return null; end if;
 select * into o from public.commerce_orders where id = p_order_id;
 if o.id is null or fuwu_private.presence_side(o) is null then return null; end if;
 select a.* into v_assign from public.order_crew_assignments a where a.order_id = o.id;
 if v_assign.order_id is null then return null; end if;
 select m.* into v_member from public.provider_team_members m where m.id = v_assign.member_id and m.status = 'active' and m.provider_id = o.provider_id;
 if v_member.id is null then return null; end if;
 select cat.slug into v_slug from public.provider_service_offerings off
  join public.service_catalog c on c.id = off.service_id join public.service_categories cat on cat.id = c.category_id where off.id = o.offering_id;
 return jsonb_build_object('name', v_member.display_name, 'role', v_member.role,
  'face_ready', exists (select 1 from public.provider_passkeys k where k.member_id = v_member.id and k.revoked_at is null),
  'adult_attested', v_member.adult_attested_at is not null,
  'qualified', v_slug is not null and v_slug = any (v_member.qualified_categories),
  'decision', v_assign.customer_decision, 'decided_at', v_assign.customer_decided_at);
end $$;

-- Üyenin iş listesi de yalnızca müşterinin onayladığı atamaları gösterir.
create or replace function public.crew_my_orders() returns jsonb
language sql stable security definer set search_path = '' as $$
 select case when auth.uid() is null then null else coalesce((
  select jsonb_agg(jsonb_build_object('id', o.id, 'service_name', o.service_name, 'provider_name', o.provider_name, 'district_name', o.district_name,
   'starts_at', o.starts_at, 'status', o.status) order by o.starts_at)
  from public.order_crew_assignments a
  join public.provider_team_members m on m.id = a.member_id
  join public.commerce_orders o on o.id = a.order_id and o.provider_id = m.provider_id
  where m.user_id = auth.uid() and m.status = 'active' and a.customer_decision = 'approved' and o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS')), '[]'::jsonb) end
$$;
