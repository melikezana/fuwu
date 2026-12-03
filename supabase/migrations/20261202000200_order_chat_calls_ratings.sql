-- Martı TAG kalıbı, sipariş sırasında iletişim ve karşılıklı güven:
-- 1) Uygulama içi mesajlaşma: müşteri ile usta yalnızca sipariş üzerinden yazışır; telefon, e-posta ve IBAN paylaşımı maskelenir.
-- 2) Uygulama numarasıyla arama: taraflar birbirini FUWU santral numarası üzerinden arar (Netgsm Linkup, sunucuda);
--    gerçek numaralar karşı tarafa ve istemciye hiç dönmez. Burada yalnızca arama talebi ve hız sınırı tutulur.
-- 3) Çift taraflı puanlama: müşteri ustayı (mevcut provider_reviews), usta da müşteriyi puanlar; usta yalnızca toplam ortalamayı görür.
-- 4) Canlı konum: usta yoldayken konumu müşteriye haritada gösterilir; müşterinin koordinatı ustaya hiçbir zaman dönmez.
begin;

create table public.order_messages (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.commerce_orders(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 sender_side text not null check(sender_side in ('customer','provider')),
 body text not null check(char_length(body) between 1 and 1000),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index order_messages_order_idx on public.order_messages(order_id,created_at);
create index order_messages_sender_idx on public.order_messages(sender_id);

create table public.order_call_requests (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.commerce_orders(id) on delete cascade,
 caller_id uuid not null references auth.users(id) on delete cascade,
 caller_side text not null check(caller_side in ('customer','provider')),
 status text not null default 'requested' check(status in ('requested','connecting','failed','unavailable')),
 provider_ref text check(provider_ref is null or char_length(provider_ref)<=120),
 created_at timestamptz not null default now()
);
create index order_call_requests_order_idx on public.order_call_requests(order_id,created_at);
create index order_call_requests_caller_idx on public.order_call_requests(caller_id);

create table public.customer_ratings (
 order_id uuid primary key references public.commerce_orders(id) on delete cascade,
 provider_id uuid not null references public.providers(id) on delete cascade,
 customer_id uuid not null references auth.users(id) on delete cascade,
 rating smallint not null check(rating between 1 and 5),
 tags text[] not null default '{}' check(cardinality(tags)<=5),
 comment text check(comment is null or char_length(comment)<=500),
 created_at timestamptz not null default now()
);
create index customer_ratings_provider_idx on public.customer_ratings(provider_id);
create index customer_ratings_customer_idx on public.customer_ratings(customer_id);

alter table public.order_messages enable row level security;
alter table public.order_call_requests enable row level security;
alter table public.customer_ratings enable row level security;
revoke all on public.order_messages,public.order_call_requests,public.customer_ratings from public,anon,authenticated;
grant all on public.order_messages,public.order_call_requests,public.customer_ratings to service_role;
create policy order_messages_server_only on public.order_messages as restrictive for all to anon,authenticated using (false) with check (false);
create policy order_call_requests_server_only on public.order_call_requests as restrictive for all to anon,authenticated using (false) with check (false);
create policy customer_ratings_server_only on public.customer_ratings as restrictive for all to anon,authenticated using (false) with check (false);
comment on policy order_messages_server_only on public.order_messages is 'Mesajlar yalnızca order_chat_send / order_chat_list üzerinden, katılımcı kontrolüyle.';
comment on policy order_call_requests_server_only on public.order_call_requests is 'Arama talebi order_call_request ile; numaralar yalnızca sunucuda (service_role) okunur.';
comment on policy customer_ratings_server_only on public.customer_ratings is 'Müşteri puanı trust_rate_customer ile yazılır; usta yalnızca toplam ortalamayı görür.';

-- Sohbet penceresi: sipariş onaylandığından iş bitiminden 24 saat sonrasına kadar (unutulan eşya, fatura sorusu).
create function fuwu_private.chat_open(o public.commerce_orders) returns boolean
language sql stable set search_path='' as $$
 select o.status in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS')
  or (o.status in ('COMPLETED','DISPUTED') and o.updated_at>now()-interval '24 hours')
$$;

-- İletişim uygulama içinde kalır: telefon, e-posta ve IBAN maskelenir (dolandırıcılık ve platform dışı ödeme riski).
create function fuwu_private.redact_contact(p text) returns text
language sql immutable set search_path='' as $$
 select regexp_replace(regexp_replace(regexp_replace(p,
  'TR[[:space:]]?[0-9]{2}([[:space:]]?[0-9]{4}){5}[[:space:]]?[0-9]{2}','[IBAN gizlendi]','gi'),
  '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}','[e-posta gizlendi]','g'),
  '(\+?90[[:space:].-]?)?\(?0?[2-58][0-9]{2}\)?[[:space:].-]?[0-9]{3}[[:space:].-]?[0-9]{2}[[:space:].-]?[0-9]{2}','[numara gizlendi]','g')
$$;

create function public.order_chat_send(p_order_id uuid,p_body text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; v_side text; v_body text; v_recent integer; m public.order_messages;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 v_side:=fuwu_private.presence_side(o);
 if o.id is null or v_side is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if not fuwu_private.chat_open(o) then return jsonb_build_object('error','chat_closed'); end if;
 v_body:=btrim(coalesce(p_body,''));
 if char_length(v_body) not between 1 and 1000 then raise exception 'invalid_selection' using errcode='22023'; end if;
 select count(*) into v_recent from public.order_messages where order_id=o.id and sender_id=auth.uid() and created_at>now()-interval '1 minute';
 if v_recent>=20 then return jsonb_build_object('error','rate_limit'); end if;
 insert into public.order_messages(order_id,sender_id,sender_side,body) values(o.id,auth.uid(),v_side,fuwu_private.redact_contact(v_body)) returning * into m;
 return jsonb_build_object('id',m.id,'side',m.sender_side,'body',m.body,'created_at',m.created_at,'read',false,'redacted',m.body<>v_body);
end $$;

create function public.order_chat_list(p_order_id uuid,p_after timestamptz default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; v_side text;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 v_side:=fuwu_private.presence_side(o);
 if o.id is null or v_side is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 -- Karşı tarafın mesajları bu listeyle görülmüş sayılır.
 update public.order_messages set read_at=now() where order_id=o.id and sender_side<>v_side and read_at is null;
 return jsonb_build_object('side',v_side,'open',fuwu_private.chat_open(o),'messages',coalesce((
  select jsonb_agg(jsonb_build_object('id',x.id,'side',x.sender_side,'body',x.body,'created_at',x.created_at,'read',x.read_at is not null) order by x.created_at)
  from (select * from public.order_messages where order_id=o.id and (p_after is null or created_at>p_after) order by created_at desc limit 200) x),'[]'::jsonb));
end $$;

-- Arama talebi: yalnızca katılımcı, yalnızca aktif siparişte, 10 dakikada en fazla 3. Numara döndürmez.
create function public.order_call_request(p_order_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; v_side text; v_recent integer; r public.order_call_requests;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 v_side:=fuwu_private.presence_side(o);
 if o.id is null or v_side is null then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if o.status not in ('CONFIRMED','PROVIDER_ON_THE_WAY','IN_PROGRESS') then return jsonb_build_object('error','call_closed'); end if;
 select count(*) into v_recent from public.order_call_requests where order_id=o.id and caller_id=auth.uid() and created_at>now()-interval '10 minutes';
 if v_recent>=3 then return jsonb_build_object('error','rate_limit'); end if;
 insert into public.order_call_requests(order_id,caller_id,caller_side) values(o.id,auth.uid(),v_side) returning * into r;
 return jsonb_build_object('request_id',r.id,'side',v_side);
end $$;

-- Usta müşteriyi puanlar: iş tamamlandıktan sonra 14 gün içinde, bir kez. Etiketler sabit listeden.
create function public.trust_rate_customer(p_order_id uuid,p_rating integer,p_tags text[] default '{}',p_comment text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.commerce_orders; p public.providers; v_tags text[]; v_comment text;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 select * into p from public.providers where id=o.provider_id;
 if o.id is null or p.user_id is distinct from auth.uid() or o.customer_id=auth.uid() then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if o.status<>'COMPLETED' or o.updated_at<now()-interval '14 days' then return jsonb_build_object('error','rating_closed'); end if;
 v_tags:=coalesce(p_tags,'{}');
 if p_rating is null or p_rating not between 1 and 5 or cardinality(v_tags)>5
  or not v_tags<@array['nazik','zamaninda','adres_dogru','iletisim_kolay','is_alani_hazir','gec_kaldi','adres_yanlis','iletisim_zor','kaba']::text[] then
  raise exception 'invalid_selection' using errcode='22023';
 end if;
 v_comment:=nullif(btrim(coalesce(p_comment,'')),'');
 if v_comment is not null and char_length(v_comment)>500 then raise exception 'invalid_selection' using errcode='22023'; end if;
 insert into public.customer_ratings(order_id,provider_id,customer_id,rating,tags,comment)
 values(o.id,o.provider_id,o.customer_id,p_rating,v_tags,fuwu_private.redact_contact(coalesce(v_comment,''))) on conflict(order_id) do nothing;
 if not found then return jsonb_build_object('error','already_rated'); end if;
 update public.customer_ratings set comment=nullif(comment,'') where order_id=o.id;
 insert into public.audit_logs(actor_user_id,entity_type,entity_id,action,metadata) values(auth.uid(),'order',o.id,'trust.customer.rated',jsonb_build_object('rating',p_rating));
 return jsonb_build_object('ok',true);
end $$;

-- Usta, siparişin müşterisinin yalnızca toplam puanını görür (en az 3 puan varsa ortalama; yoksa "yeni müşteri").
create function public.trust_customer_rating(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.commerce_orders; p public.providers; v_avg numeric; v_count integer;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 select * into p from public.providers where id=o.provider_id;
 if o.id is null or p.user_id is distinct from auth.uid() then raise exception 'transition_forbidden' using errcode='42501'; end if;
 select avg(rating),count(*) into v_avg,v_count from public.customer_ratings where customer_id=o.customer_id;
 return jsonb_build_object('average',case when v_count>=3 then round(v_avg,1) end,'count',v_count,
  'rated',exists(select 1 from public.customer_ratings where order_id=o.id),
  'can_rate',o.status='COMPLETED' and o.updated_at>=now()-interval '14 days' and not exists(select 1 from public.customer_ratings where order_id=o.id));
end $$;

create function public.trust_my_customer_rating() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_avg numeric; v_count integer;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select avg(rating),count(*) into v_avg,v_count from public.customer_ratings where customer_id=auth.uid();
 -- Henüz puan yoksa boş döner (yalnızca oturum sahibinin kendi durumu).
 if v_count=0 then return null; end if;
 return jsonb_build_object('average',round(v_avg,1),'count',v_count);
end $$;

-- Usta yoldayken müşteri onu haritada görür (Martı/Uber kalıbı): yalnızca müşteriye, yalnızca "yolda" durumunda,
-- yalnızca son 2 dakikalık ve ≤150 m doğruluktaki konum. Müşterinin koordinatı ustaya hiçbir fonksiyonla dönmez.
create function public.trust_provider_position(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o public.commerce_orders; v public.order_presence;
begin
 if auth.uid() is null then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into o from public.commerce_orders where id=p_order_id;
 if o.id is null or o.customer_id is distinct from auth.uid() then raise exception 'transition_forbidden' using errcode='42501'; end if;
 if o.status<>'PROVIDER_ON_THE_WAY' then return null; end if;
 select * into v from public.order_presence where order_id=o.id and side='provider' and recorded_at>now()-interval '2 minutes' and accuracy_m<=150;
 if v.order_id is null then return null; end if;
 return jsonb_build_object('lat',round(v.lat::numeric,5),'lng',round(v.lng::numeric,5),'accuracy_m',round(v.accuracy_m),'recorded_at',v.recorded_at);
end $$;

revoke all on function fuwu_private.chat_open(public.commerce_orders),fuwu_private.redact_contact(text) from public,anon,authenticated;
revoke all on function public.order_chat_send(uuid,text),public.order_chat_list(uuid,timestamptz),public.order_call_request(uuid),
 public.trust_rate_customer(uuid,integer,text[],text),public.trust_customer_rating(uuid),public.trust_my_customer_rating(),public.trust_provider_position(uuid) from public,anon;
grant execute on function public.order_chat_send(uuid,text),public.order_chat_list(uuid,timestamptz),public.order_call_request(uuid),
 public.trust_rate_customer(uuid,integer,text[],text),public.trust_customer_rating(uuid),public.trust_my_customer_rating(),public.trust_provider_position(uuid) to authenticated;

commit;
