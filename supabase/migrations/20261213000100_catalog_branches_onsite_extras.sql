-- FUWU: kategorilere dal hizmetler + iş sırasında ek iş (Martı TAG'deki "ek durak" gibi).
--
-- 1) Katalog: her kategoride en çok istenen işler ayrı hizmet olur (ör. Tesisat › Gider ve tıkanıklık açma).
--    Fiyat ve süre her zaman ustanın kendi teklifindedir; burada yalnızca kapsam ve paket var. Tekrar çalıştırmak güvenlidir.
-- 2) Ek iş: iş başladıktan sonra usta, siparişin hizmetine ait hazır ekstralardan (fiyatı FUWU kataloğunda) ya da kendi
--    yazdığı kalemden (fiyatını kendisi girer) ek iş önerir. Müşteri onaylamadan hiçbir şey eklenmez; onaylanan ek işler
--    kapıda ödenecek toplama eklenir. Bekleyen öneri varken iş tamamlanamaz (mevcut tetikleyici).
begin;

-- 1 · Kategori dalları -------------------------------------------------------------------------
with defs(category_slug, slug, name, description, scope, exclusions, image_url, pricing_type) as (values
  ('tesisat', 'gider-tikaniklik-acma', 'Gider ve tıkanıklık açma', 'Lavabo, duş ya da mutfak gideri yeniden aksın.',
   'Bir gider noktasının (lavabo, duş, küvet ya da mutfak) sifonunun sökülüp temizlenmesi, el tipi spiral ya da vantuzla tıkanıklığın açılması ve akış kontrolü.',
   'Ana kolon ve bina gideri, kamera ile görüntüleme, kırma ve boru değişimi dahil değildir.',
   '/images/services/plumbing-work.webp', 'FIXED_PRICE'),
  ('tesisat', 'su-kacagi-tespiti', 'Su kaçağı tespiti', 'Kaçağın yerini bulmadan duvar kırılmasın.',
   'Sayaç ve basınç kontrolüyle kaçağın olup olmadığının ve yaklaşık yerinin tespit edilmesi; yapılacak onarımın yazılı fiyatlandırılması.',
   'Kırma, onarım ve kamera ya da termal cihazla detaylı tarama bu hizmete dahil değildir; onarım ayrıca onayınızla başlar.',
   '/images/services/plumbing-work.webp', 'DIAGNOSTIC_SERVICE'),
  ('tesisat', 'klozet-rezervuar-tamiri', 'Klozet ve rezervuar tamiri', 'Sürekli akan rezervuara son.',
   'Bir adet klozet rezervuarının iç takımının ayarlanması ya da değiştirilmesi, şamandıra ve basma butonu kontrolü, sızdırmazlık testi.',
   'Yedek parça, klozet değişimi ve gömme rezervuar duvar açma işleri dahil değildir.',
   '/images/services/plumbing-work.webp', 'FIXED_PRICE'),
  ('tesisat', 'petek-temizligi', 'Petek temizliği', 'Petekler yeniden tam ısıtsın.',
   'Kalorifer peteklerinin makineyle ilaçlı yıkanması, havasının alınması ve sistem basıncının kontrolü.',
   'Kombi bakımı ve arızası, petek ya da vana değişimi ve tesisat onarımı dahil değildir.',
   '/images/services/plumbing-work.webp', 'VARIANT_BASED'),
  ('elektrik-hizmeti', 'priz-anahtar-montaji', 'Priz ve anahtar montajı', 'Bozuk priz ve anahtar dert olmasın.',
   'Mevcut hatta bir adet priz ya da anahtarın sökülüp yenisinin takılması ve çalışma kontrolü.',
   'Priz ve anahtar ürünü, yeni hat çekme ve duvar kırma dahil değildir.',
   '/images/services/electrical.webp', 'FIXED_PRICE'),
  ('elektrik-hizmeti', 'avize-aydinlatma-montaji', 'Avize ve aydınlatma montajı', 'Işığınız yerinde, güvenle.',
   'Mevcut tavan bağlantısına bir adet avize, plafonyer ya da aplikin asılması ve bağlanması, çalışma kontrolü.',
   'Ürün, yeni hat çekme, asma tavan açma ve 4 metreden yüksek tavan işleri dahil değildir.',
   '/images/services/electrical.webp', 'FIXED_PRICE'),
  ('elektrik-hizmeti', 'sigorta-pano-kontrolu', 'Sigorta ve pano kontrolü', 'Sigorta atıyorsa sebebini bulalım.',
   'Dairenin sigorta panosunun ve kaçak akım rölesinin kontrolü, sorunun tespiti ve yapılacak işin yazılı fiyatlandırılması.',
   'Pano yenileme, malzeme ve onarım bu hizmete dahil değildir; onarım ayrıca onayınızla başlar.',
   '/images/services/electrical.webp', 'DIAGNOSTIC_SERVICE'),
  ('klima-beyaz-esya', 'klima-montaji', 'Klima montajı', 'Yeni klimanız ilk günden verimli.',
   'Bir adet split klimanın iç ve dış ünitesinin montajı, 3 metreye kadar bakır boru bağlantısı, vakum ve çalışma testi.',
   'Klima, 3 metreyi aşan boru, karot delme, dış cephe iskelesi ve elektrik hattı çekme dahil değildir.',
   '/images/services/climate.webp', 'FIXED_PRICE'),
  ('klima-beyaz-esya', 'beyaz-esya-ariza-tespiti', 'Beyaz eşya arıza tespiti', 'Çamaşır, bulaşık makinesi ya da buzdolabı.',
   'Bir adet beyaz eşyanın arızasının yerinde tespiti ve onarımın yazılı fiyatlandırılması.',
   'Yedek parça ve onarım bu hizmete dahil değildir; onarım ayrıca onayınızla başlar. Garantili ürünlerde yetkili servise başvurun.',
   '/images/services/appliance.webp', 'DIAGNOSTIC_SERVICE'),
  ('mobilya-montaj', 'tv-duvar-montaji', 'TV duvar montajı', 'Televizyon duvara, kablolar düzene.',
   'Bir adet televizyonun uygun duvara askı aparatıyla monte edilmesi, terazi ayarı ve kablo düzeni.',
   'Askı aparatı, kablo kanalı malzemesi ve alçıpan duvar güçlendirme dahil değildir.',
   '/images/services/furniture.webp', 'FIXED_PRICE'),
  ('mobilya-montaj', 'perde-korniz-montaji', 'Perde ve korniş montajı', 'Perdeler dimdik, raylar sağlam.',
   'Bir pencere için korniş ya da perde rayının ölçülüp duvara veya tavana monte edilmesi.',
   'Korniş, ray ve perde ürünü ile perde dikimi dahil değildir.',
   '/images/services/furniture.webp', 'FIXED_PRICE')
)
insert into public.service_catalog (category_id, slug, name, description, scope, exclusions, image_url, pricing_type)
select c.id, d.slug, d.name, d.description, d.scope, d.exclusions, d.image_url, d.pricing_type
from defs d
join public.service_categories c on c.slug = d.category_slug
where not exists (select 1 from public.service_catalog s where s.slug = d.slug);

with variant_defs(service_slug, name, position) as (values
  ('petek-temizligi', '6 peteğe kadar', 1), ('petek-temizligi', '10 peteğe kadar', 2), ('petek-temizligi', '15 peteğe kadar', 3)
)
insert into public.service_variants (service_id, name)
select s.id, v.name
from variant_defs v
join public.service_catalog s on s.slug = v.service_slug and s.pricing_type = 'VARIANT_BASED'
where not exists (select 1 from public.service_variants x where x.service_id = s.id and x.provider_id is null and x.name = v.name)
order by s.slug, v.position;

-- 2 · İş sırasında ek iş -----------------------------------------------------------------------
alter table public.order_scope_changes
 add column if not exists title text check (title is null or length(btrim(title)) between 3 and 80),
 add column if not exists addon_id uuid references public.service_addons(id),
 add column if not exists quantity integer not null default 1 check (quantity between 1 and 20),
 add column if not exists unit_price_minor integer check (unit_price_minor is null or unit_price_minor between 100 and 5000000);
create index if not exists order_scope_changes_addon on public.order_scope_changes(addon_id);

-- Usta ek iş önerir. Katalog ekstrası seçilirse fiyat sunucuda katalogdan alınır (istemci fiyatı yok sayılır);
-- serbest kalemde usta adını ve birim fiyatını girer (1–50.000 TL, en çok 20 adet). Aynı anda tek bekleyen öneri olur.
create or replace function public.commerce_propose_extra(p_order_id uuid, p_addon_id uuid default null, p_quantity integer default 1, p_title text default null, p_unit_price_minor integer default null, p_note text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; pid uuid; sid uuid; a public.service_addons; t text; unit integer; qty integer; cid uuid; scope_text text;
begin
 select user_id into pid from public.providers where id=(select provider_id from public.commerce_orders where id=p_order_id) for update;
 select * into o from public.commerce_orders where id=p_order_id for update;
 if auth.uid() is null or o.id is null then raise exception 'forbidden' using errcode='42501'; end if;
 if pid is distinct from auth.uid() or o.customer_id=auth.uid() then raise exception 'forbidden' using errcode='42501'; end if;
 if o.status<>'IN_PROGRESS' or o.service_completed_at is not null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if exists(select 1 from public.order_scope_changes where order_id=o.id and status='proposed') then raise exception 'extra_pending' using errcode='22023'; end if;
 qty := coalesce(p_quantity,1);
 if qty not between 1 and 20 then raise exception 'invalid_selection' using errcode='22023'; end if;
 if p_addon_id is not null then
  select service_id into sid from public.provider_service_offerings where id=o.offering_id;
  select * into a from public.service_addons where id=p_addon_id and is_active and service_id=sid;
  if a.id is null or qty>a.max_quantity then raise exception 'invalid_selection' using errcode='22023'; end if;
  t := a.name; unit := a.price_minor;
 else
  t := btrim(coalesce(p_title,''));
  unit := p_unit_price_minor;
  if length(t) not between 3 and 80 or unit is null or unit not between 100 and 5000000 then raise exception 'invalid_selection' using errcode='22023'; end if;
 end if;
 scope_text := left('Ek iş: '||t||case when qty>1 then ' × '||qty else '' end||case when length(btrim(coalesce(p_note,'')))>0 then ' — '||btrim(p_note) else '' end, 2000);
 insert into public.order_scope_changes(order_id,scope,extra_minor,proposed_by,title,addon_id,quantity,unit_price_minor)
 values(o.id,scope_text,unit*qty,auth.uid(),t,a.id,qty,unit) returning id into cid;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata)
 values(auth.uid(),'order',o.id,'trust.scope.proposed',jsonb_build_object('change_id',cid,'addon_id',a.id,'quantity',qty,'unit_price_minor',unit,'extra_minor',unit*qty));
 return cid;
end $$;
revoke all on function public.commerce_propose_extra(uuid,uuid,integer,text,integer,text) from public,anon,authenticated;
grant execute on function public.commerce_propose_extra(uuid,uuid,integer,text,integer,text) to authenticated;

-- Onaylanan ek işlerin toplamı: kapıda ödenecek tutar = sipariş toplamı + bu toplam. Yalnızca siparişin tarafları ve admin görür.
create or replace function public.commerce_order_extras_minor(p_order_id uuid) returns integer
language sql stable security definer set search_path='' as $$
 select coalesce(sum(c.extra_minor),0)::integer from public.order_scope_changes c join public.commerce_orders o on o.id=c.order_id
 where c.order_id=p_order_id and c.status='accepted'
   and (o.customer_id=auth.uid() or exists(select 1 from public.providers p where p.id=o.provider_id and p.user_id=auth.uid()) or public.current_user_is_admin())
$$;
revoke all on function public.commerce_order_extras_minor(uuid) from public,anon,authenticated;
grant execute on function public.commerce_order_extras_minor(uuid) to authenticated;

commit;
